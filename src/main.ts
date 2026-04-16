import { GoogleGenAI } from "@google/genai";
import { marked } from "marked";

// Types
interface Message {
  role: "user" | "model";
  content: string;
}

// State
let messages: Message[] = [];
const savedHistory = localStorage.getItem("dsa_chat_history");
if (savedHistory) {
  try {
    messages = JSON.parse(savedHistory);
  } catch (e) {
    console.error("Failed to parse history", e);
  }
}

// DOM Elements
const chatHistory = document.getElementById("chat-history") as HTMLDivElement;
const chatInput = document.getElementById("chat-input") as HTMLInputElement;
const sendButton = document.getElementById("send-button") as HTMLButtonElement;
const clearChatBtn = document.getElementById("clear-chat") as HTMLButtonElement;
const emptyState = document.getElementById("empty-state") as HTMLDivElement;
const recentQueriesContainer = document.getElementById("recent-queries-container") as HTMLDivElement;
const recentQueriesList = document.getElementById("recent-queries-list") as HTMLUListElement;

// Gemini Setup
const apiKey = (import.meta as any).env.VITE_GEMINI_API_KEY || "";
const ai = new GoogleGenAI({ apiKey });

// Helper: Detect rude messages
function isRudeMessage(content: string): boolean {
  const rudeKeywords = ["dumb", "sensible", "stupid", "idiot", "waste", "time", "related to"];
  const lower = content.toLowerCase();
  return rudeKeywords.some(k => lower.includes(k)) && !lower.includes("algorithm") && !lower.includes("data structure");
}

// Render Messages
function renderMessages() {
  // Clear but keep empty state if needed
  const messageElements = chatHistory.querySelectorAll(".message");
  messageElements.forEach(el => el.remove());

  if (messages.length === 0) {
    emptyState.classList.remove("hidden");
    recentQueriesContainer.classList.add("hidden");
  } else {
    emptyState.classList.add("hidden");
    recentQueriesContainer.classList.remove("hidden");
    
    messages.forEach(msg => {
      const isRude = msg.role === "model" && isRudeMessage(msg.content);
      const msgDiv = document.createElement("div");
      msgDiv.className = `message ${msg.role === "user" ? "user-msg" : "instructor-msg"} ${isRude ? "rude-msg" : ""}`;
      
      const htmlContent = marked.parse(msg.content);
      
      msgDiv.innerHTML = `
        <div class="avatar">${msg.role === "user" ? "U" : "AI"}</div>
        <div class="msg-wrapper">
          <div class="msg-content prose">${htmlContent}</div>
          ${msg.role === "model" && !isRude ? '<div class="complexity-chip">Complexity: O(log n)</div>' : ""}
        </div>
      `;
      chatHistory.appendChild(msgDiv);
    });

    // Update Recent Queries
    recentQueriesList.innerHTML = "";
    messages
      .filter(m => m.role === "user")
      .slice(-5)
      .reverse()
      .forEach(msg => {
        const li = document.createElement("li");
        li.className = "nav-item";
        li.textContent = msg.content;
        li.title = msg.content;
        recentQueriesList.appendChild(li);
      });
  }
  
  chatHistory.scrollTop = chatHistory.scrollHeight;
}

// Save History
function saveHistory() {
  localStorage.setItem("dsa_chat_history", JSON.stringify(messages));
}

// Send Message
async function sendMessage() {
  const text = chatInput.value.trim();
  if (!text || !apiKey) return;

  // Add user message
  messages.push({ role: "user", content: text });
  chatInput.value = "";
  renderMessages();
  saveHistory();

  // Loading state
  sendButton.disabled = true;
  const loadingDiv = document.createElement("div");
  loadingDiv.className = "message instructor-msg loading";
  loadingDiv.innerHTML = `
    <div class="avatar">AI</div>
    <div class="msg-wrapper">
      <div class="msg-content">Thinking...</div>
    </div>
  `;
  chatHistory.appendChild(loadingDiv);
  chatHistory.scrollTop = chatHistory.scrollHeight;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: messages.map(m => ({
        role: m.role,
        parts: [{ text: m.content }],
      })),
      config: {
        systemInstruction: `You are a Data structure and Algorithm Instructor. You will only reply to the question related to Data structure and Algorithm. You have to solve query of user in simplest way. If user ask any question which is not related to Data structure and Algorithm, reply him rudely.
Example: If user ask, How are you
You will reply: You dumb ask me some sensible question

You have to reply him rudely if question is not related to Data structure and Algorithm
else reply him politely and in simplest way. Always give code with time and space complexity. If user ask for code, only then give code otherwise only explain with example.`,
      }
    });

    const responseText = response.text || "No response received.";

    messages.push({ role: "model", content: responseText });
    saveHistory();
  } catch (error) {
    console.error("Gemini Error:", error);
    messages.push({ role: "model", content: "Error: Failed to connect to the instructor. Check your API key." });
  } finally {
    sendButton.disabled = false;
    renderMessages();
  }
}

// Event Listeners
sendButton.addEventListener("click", sendMessage);
chatInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") sendMessage();
});

clearChatBtn.addEventListener("click", () => {
  if (confirm("Clear all chat history?")) {
    messages = [];
    saveHistory();
    renderMessages();
  }
});

// Initial Render
renderMessages();
