import { GoogleGenAI } from "@google/genai";
import { Task } from "../types";

const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export const auraAI = {
  async prioritizeTasks(tasks: Task[]): Promise<string> {
    const model = "gemini-3-flash-preview";
    const prompt = `
      You are Aura, an elite productivity AI. 
      Analyze the following tasks and provide a strategic prioritization plan.
      Focus on "Deep Work" principles (Cal Newport) and the Eisenhower Matrix.
      
      Tasks:
      ${JSON.stringify(tasks, null, 2)}
      
      Provide your response in Markdown. Include:
      1. The "One Big Thing" for today.
      2. A suggested sequence for deep work blocks.
      3. Brief advice on how to tackle the most challenging task.
    `;

    try {
      const response = await genAI.models.generateContent({
        model,
        contents: [{ parts: [{ text: prompt }] }],
      });
      return response.text || "I couldn't generate a plan right now. Let's focus on your top task.";
    } catch (error) {
      console.error("AI Prioritization Error:", error);
      return "Focus on your most impactful task first.";
    }
  },

  async suggestBreakActivity(focusDurationMinutes: number): Promise<string> {
    const model = "gemini-3-flash-preview";
    const prompt = `Suggest a quick 5-10 minute restorative break activity for someone who just finished ${focusDurationMinutes} minutes of deep work. Keep it concise and science-based.`;
    
    try {
      const response = await genAI.models.generateContent({
        model,
        contents: [{ parts: [{ text: prompt }] }],
      });
      return response.text || "Stretch and hydrate.";
    } catch (error) {
      return "Take a short walk and breathe deeply.";
    }
  }
};
