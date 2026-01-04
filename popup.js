// popup.js

const models = [
  {
    id: 'gemini',
    name: 'Google Gemini 2.5 Flash',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    keyName: 'apiKey'
  },
  {
    id: 'openai',
    name: 'OpenAI GPT-4',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    keyName: 'openaiKey'
  }
  // Add more models here easily
];

let apiKeys = {};

// Load saved API keys on popup open
document.addEventListener('DOMContentLoaded', async () => {
  const keys = models.map(m => m.keyName);
  const result = await chrome.storage.local.get(keys);
  apiKeys = result;
  populateModelSelect();
});

// Populate the model select dropdown
function populateModelSelect() {
  const select = document.getElementById('modelSelect');
  select.innerHTML = '';
  models.forEach(model => {
    const option = document.createElement('option');
    option.value = model.id;
    option.textContent = model.name;
    select.appendChild(option);
  });
  if (select.options.length > 0) {
    select.value = select.options[0].value;
    updateKeyDisplay(select.value);
  }
}

// Update key display based on selected model
function updateKeyDisplay(modelId) {
  const model = models.find(m => m.id === modelId);
  if (!model) return;
  document.getElementById('modelName').textContent = model.name;
  const hasKey = apiKeys[model.keyName];
  document.getElementById('apiKeyLabel').style.display = hasKey ? 'none' : 'block';
  if (hasKey) {
    document.getElementById('apiKey').style.display = 'none';
    document.getElementById('keyActions').style.display = 'none';
    document.getElementById('keyStatus').style.display = 'block';
  } else {
    document.getElementById('apiKey').style.display = 'block';
    document.getElementById('keyActions').style.display = 'block';
    document.getElementById('keyStatus').style.display = 'none';
  }
  document.getElementById('apiKey').value = '';
}

// Show key input section for a model
function showKeySection(modelId) {
  const model = models.find(m => m.id === modelId);
  document.getElementById('modelName').textContent = model.name;
  document.getElementById('keySection').style.display = 'block';
  document.getElementById('keySaved').style.display = 'none';
}

// Model select change
document.getElementById('modelSelect').addEventListener('change', (e) => {
  const modelId = e.target.value;
  document.getElementById('error').textContent = '';
  updateKeyDisplay(modelId);
});

// Save key button
document.getElementById('saveKey').addEventListener('click', async () => {
  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey) {
    alert('Please enter an API key to save.');
    return;
  }
  const modelId = document.getElementById('modelSelect').value;
  const model = models.find(m => m.id === modelId);
  apiKeys[model.keyName] = apiKey;
  await chrome.storage.local.set({ [model.keyName]: apiKey });
  updateKeyDisplay(modelId);
});

// Cancel key button
document.getElementById('cancelKey').addEventListener('click', () => {
  document.getElementById('apiKey').value = '';
  const modelId = document.getElementById('modelSelect').value;
  updateKeyDisplay(modelId);
});

// Edit key button
document.getElementById('editKey').addEventListener('click', () => {
  const modelId = document.getElementById('modelSelect').value;
  const model = models.find(m => m.id === modelId);
  document.getElementById('apiKeyLabel').style.display = 'block';
  document.getElementById('apiKey').style.display = 'block';
  document.getElementById('apiKey').value = apiKeys[model.keyName] || '';
  document.getElementById('keyActions').style.display = 'block';
  document.getElementById('keyStatus').style.display = 'none';
});

// Delete key button
document.getElementById('deleteKey').addEventListener('click', async () => {
  const modelId = document.getElementById('modelSelect').value;
  const model = models.find(m => m.id === modelId);
  delete apiKeys[model.keyName];
  await chrome.storage.local.remove([model.keyName]);
  document.getElementById('apiKey').value = '';
  updateKeyDisplay(modelId);
});

// Summarize button
document.getElementById('clickMe').addEventListener('click', async () => {
  const modelId = document.getElementById('modelSelect').value;
  if (!modelId) {
    alert('Please select a model.');
    return;
  }
  const model = models.find(m => m.id === modelId);
  const apiKey = apiKeys[model.keyName];
  if (!apiKey) {
    document.getElementById('error').textContent = 'No API key provided for this model. Please add one.';
    updateKeyDisplay(modelId);
    return;
  }

  const summaryDiv = document.getElementById('summary');
  summaryDiv.textContent = 'Extracting page content...';
  document.getElementById('error').textContent = '';

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      function: () => {
        const body = document.body.innerText;
        return body.replace(/\s+/g, ' ').substring(0, 10000);
      }
    });

    const pageText = results[0].result;
    if (!pageText || pageText.trim().length === 0) {
      summaryDiv.textContent = 'No text content found on the page.';
      return;
    }

    summaryDiv.textContent = 'Summarizing...';

    let response;
    if (model.id === 'gemini') {
      response = await fetch(`${model.endpoint}?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: `Summarize this:\n\n${pageText}` }] }]
        })
      });
    } else if (model.id === 'openai') {
      response = await fetch(model.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-4',
          messages: [{ role: 'user', content: `Summarize this:\n\n${pageText}` }],
          max_tokens: 500
        })
      });
    }

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      let errorMessage = `API Error: ${response.status} ${response.statusText}`;
      if (errorData && errorData.error) {
        errorMessage = `API Error (${response.status}): ${errorData.error.message || errorData.error}`;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    let summary = '';
    if (model.id === 'gemini') {
      if (data.candidates && data.candidates.length > 0) {
        summary = data.candidates[0].content.parts[0].text.trim();
      } else {
        summary = "Summary blocked by safety filters.";
      }
    } else if (model.id === 'openai') {
      if (data.choices && data.choices.length > 0) {
        summary = data.choices[0].message.content.trim();
      } else {
        summary = "No summary generated.";
      }
    }

    summaryDiv.innerHTML = marked.parse(summary);

  } catch (error) {
    console.error(error);
    summaryDiv.style.color = 'red';
    summaryDiv.textContent = error.message;
  }
});