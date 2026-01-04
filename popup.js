// popup.js

// Load saved API key on popup open
document.addEventListener('DOMContentLoaded', async () => {
  const result = await chrome.storage.local.get(['apiKey']);
  if (result.apiKey) {
    document.getElementById('keySection').style.display = 'none';
    document.getElementById('keySaved').style.display = 'block';
  } else {
    document.getElementById('keySection').style.display = 'block';
    document.getElementById('keySaved').style.display = 'none';
  }
});

// Save key button
document.getElementById('saveKey').addEventListener('click', async () => {
  const apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey) {
    alert('Please enter an API key to save.');
    return;
  }
  await chrome.storage.local.set({ apiKey });
  document.getElementById('keySection').style.display = 'none';
  document.getElementById('keySaved').style.display = 'block';
});

// Edit key button
document.getElementById('editKey').addEventListener('click', () => {
  document.getElementById('keySection').style.display = 'block';
  document.getElementById('keySaved').style.display = 'none';
});

// Delete key button
document.getElementById('deleteKey').addEventListener('click', async () => {
  await chrome.storage.local.remove(['apiKey']);
  document.getElementById('apiKey').value = '';
  document.getElementById('keySection').style.display = 'block';
  document.getElementById('keySaved').style.display = 'none';
});

document.getElementById('clickMe').addEventListener('click', async () => {
  // Get API key from storage or input
  let apiKey = document.getElementById('apiKey').value.trim();
  if (!apiKey) {
    const result = await chrome.storage.local.get(['apiKey']);
    apiKey = result.apiKey;
  }

  if (!apiKey) {
    alert('Please enter or save your Google Gemini API key.');
    return;
  }

  const summaryDiv = document.getElementById('summary');
  summaryDiv.textContent = 'Extracting page content...';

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

    // 2. USE THE CORRECT MODEL 
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Summarize this:\n\n${pageText}` }] }]
      })
    });

    // 3. DETAILED ERROR HANDLING
    if (!response.ok) {
      // Try to parse the specific error JSON from Google
      const errorData = await response.json().catch(() => null);
      
      let errorMessage = `API Error: ${response.status} ${response.statusText}`;
      
      // If Google sent a detailed error message, use that instead
      if (errorData && errorData.error && errorData.error.message) {
        errorMessage = `API Error (${response.status}): ${errorData.error.message}`;
      }

      throw new Error(errorMessage);
    }

    const data = await response.json();
    
    if (data.candidates && data.candidates.length > 0) {
        summaryDiv.textContent = data.candidates[0].content.parts[0].text.trim();
    } else {
        summaryDiv.textContent = "Summary blocked by safety filters.";
    }

  } catch (error) {
    // 4. DISPLAY THE ERROR ON SCREEN
    console.error(error);
    summaryDiv.style.color = 'red'; // Make error distinct
    summaryDiv.textContent = error.message;
  }
});