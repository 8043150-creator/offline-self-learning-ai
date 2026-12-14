import * as webllm from "https://esm.run";

// 1. Register Service Worker so the webpage itself opens without internet
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js");
}

const chatBox = document.getElementById("chat-box");
const userInput = document.getElementById("user-input");
const sendBtn = document.getElementById("send-btn");
const statusBadge = document.getElementById("status");
const memoryList = document.getElementById("memory-list");
const clearMemBtn = document.getElementById("clear-mem");

// 2. Load saved facts from your Chromebook's local storage
let memory = JSON.parse(localStorage.getItem("chromebook_ai_memory") || "[]");
renderMemory();

function renderMemory() {
  memoryList.innerHTML = memory.length
    ? memory.map(item => `<li>${item}</li>`).join("")
    : "<li>No facts learned yet. Chat with me to teach me!</li>";
}

function addMessage(sender, text, type) {
  const div = document.createElement("div");
  div.className = `msg ${type}`;
  div.innerHTML = `<strong>${sender}:</strong> ${text}`;
  chatBox.appendChild(div);
  chatBox.scrollTop = chatBox.scrollHeight;
}

// 3. Load a lightweight, Chromebook-friendly AI model
addMessage("System", "Downloading AI model to your Chromebook cache (first time only)...", "sys");

let engine;
try {
  engine = await webllm.CreateMLCEngine("Qwen2.5-1.5B-Instruct-q4f16_1-MLC", {
    initProgressCallback: (report) => {
      statusBadge.textContent = report.text.slice(0, 35) + "...";
    }
  });

  statusBadge.textContent = "Offline Ready";
  statusBadge.className = "badge ready";
  userInput.placeholder = "Ask anything or tell me about yourself...";
  userInput.disabled = false;
  sendBtn.disabled = false;
  addMessage("System", "AI loaded! You can turn off Wi-Fi now—everything runs locally.", "sys");
} catch (err) {
  statusBadge.textContent = "Error";
  addMessage("System", `Could not start WebGPU AI: ${err.message}`, "sys");
}

// 4. Chat and Self-Learning Loop
async function sendMessage() {
  const text = userInput.value.trim();
  if (!text || !engine) return;

  userInput.value = "";
  userInput.disabled = true;
  sendBtn.disabled = true;
  addMessage("You", text, "user");

  // Answer using everything the AI has learned so far
  const systemPrompt = `You are a helpful offline AI running on a Chromebook. Use these learned facts about the user when relevant:\n- ${memory.join("\n- ")}`;
  
  const reply = await engine.chat.completions.create({
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: text }
    ]
  });

  addMessage("AI", reply.choices[0].message.content, "ai");

  // Self-learning step: Extract a new fact silently in the background
  const learner = await engine.chat.completions.create({
    messages: [
      { role: "system", content: "Extract ONE short factual statement about the user or their preferences from their message (e.g., 'User likes coding'). If there is nothing new to learn, reply strictly with NONE." },
      { role: "user", content: text }
    ]
  });

  const learnedFact = learner.choices[0].message.content.trim();
  if (learnedFact !== "NONE" && !learnedFact.includes("NONE") && !memory.includes(learnedFact)) {
    memory.push(learnedFact);
    localStorage.setItem("chromebook_ai_memory", JSON.stringify(memory));
    renderMemory();
    addMessage("System", `Learned & saved offline: "${learnedFact}"`, "sys");
  }

  userInput.disabled = false;
  sendBtn.disabled = false;
  userInput.focus();
}

clearMemBtn.addEventListener("click", () => {
  localStorage.removeItem("chromebook_ai_memory");
  memory = [];
  renderMemory();
  addMessage("System", "Memory wiped.", "sys");
});

sendBtn.addEventListener("click", sendMessage);
userInput.addEventListener("keypress", (e) => { if (e.key === "Enter") sendMessage(); });
