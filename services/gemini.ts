
import { GoogleGenAI } from "@google/genai";

export const getMotivationalMessage = async () => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: "Generate a short, energetic, and slightly aggressive 1-sentence wake-up message for someone who just turned off their alarm by exposing it to light. Use Portuguese (Brazil).",
      config: {
        temperature: 0.9,
      }
    });
    return response.text || "Bom dia! Hora de vencer.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Bom dia! O sol já nasceu.";
  }
};
