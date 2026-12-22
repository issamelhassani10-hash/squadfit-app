# SquadFit — Free Shared AI Gym Tracker (Vercel + Google Drive + Gemini)

## 1. Set up Google Drive Backend (2 min)
1. Go to [script.google.com](https://script.google.com) -> **New project**.
2. Paste the contents of `Code.gs` into the editor and save.
3. Go to **Project Settings (gear icon) -> Script Properties -> Add script property**:
   - Property: `GEMINI_API_KEY`
   - Value: your free API key from [Google AI Studio](https://aistudio.google.com)
4. Click **Deploy -> New deployment -> Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
5. Copy the generated Web App URL (ends in `/exec`).
*(On first request, the script automatically creates `Gym_Group_Tracker` in your Google Drive with 4 tabs.)*

## 2. Deploy Frontend to Vercel (1 min)
1. Push this folder to a GitHub repository (or run `npx vercel` inside this folder).
2. Import the repo on [vercel.com](https://vercel.com) and click **Deploy**.

## 3. Connect & Share with Friends
1. Open your Vercel link -> click **⚙ API** -> paste your Apps Script `/exec` URL -> **Save & Connect**.
2. Go to **+ Friend** to register you and each friend. Gemini calculates everyone's calories, macros, and sleep targets automatically and keeps everyone synced!
