/**
 * SquadFit — Google Apps Script Backend
 * Database: Google Sheets in your Google Drive
 * AI Brain: Gemini API (set GEMINI_API_KEY in Project Settings -> Script Properties)
 */

const SHEET_NAME = 'Gym_Group_Tracker';

function getOrCreateSpreadsheet() {
  const props = PropertiesService.getScriptProperties();
  let ssId = props.getProperty('SPREADSHEET_ID');
  let ss;
  if (ssId) {
    try { ss = SpreadsheetApp.openById(ssId); } catch (e) {}
  }
  if (!ss) {
    ss = SpreadsheetApp.create(SHEET_NAME);
    props.setProperty('SPREADSHEET_ID', ss.getId());
    initTabs(ss);
  }
  return ss;
}

function initTabs(ss) {
  const tabs = {
    'Users': ['UserID', 'Name', 'Email', 'Age', 'Height_cm', 'StartWeight_kg', 'CurrentWeight_kg', 'Goal', 'Experience', 'PreferredRestDays', 'DailyCalories', 'Protein_g', 'Carbs_g', 'Fats_g', 'SleepTarget_hrs', 'CreatedAt'],
    'Master_Program': ['DayNumber', 'DayName', 'MuscleGroup', 'Exercises_JSON', 'IsGroupSession'],
    'Session_Logs': ['LogID', 'Date', 'UserID', 'UserName', 'DayNumber', 'MuscleGroup', 'Status', 'WeightsLogged_JSON', 'SleepHours', 'CaloriesLogged', 'Notes', 'Timestamp'],
    'AI_Adaptations': ['AdaptationID', 'UserID', 'UserName', 'Date', 'MissedSession', 'NewScheduleSuggestion', 'NutritionTip', 'SleepTip']
  };
  for (const [name, headers] of Object.entries(tabs)) {
    let sh = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sh.getLastRow() === 0) sh.appendRow(headers);
  }
  // Seed default 4-day shared program
  const prog = ss.getSheetByName('Master_Program');
  if (prog.getLastRow() === 1) {
    const defaults = [
      [1, 'Monday', 'Push (Chest/Shoulders/Triceps)', JSON.stringify([{name:'Bench Press',sets:4,reps:'8-10'},{name:'Overhead Press',sets:3,reps:'8-12'},{name:'Incline Dumbbell Press',sets:3,reps:'10-12'},{name:'Lateral Raises',sets:4,reps:'15'},{name:'Tricep Pushdown',sets:3,reps:'12-15'}]), true],
      [2, 'Tuesday', 'Pull (Back/Biceps)', JSON.stringify([{name:'Pull-Ups / Lat Pulldown',sets:4,reps:'8-12'},{name:'Barbell Row',sets:4,reps:'8-10'},{name:'Seated Cable Row',sets:3,reps:'10-12'},{name:'Face Pulls',sets:3,reps:'15'},{name:'Barbell Curl',sets:3,reps:'10-12'}]), true],
      [3, 'Wednesday', 'Rest / Active Recovery', JSON.stringify([{name:'Light Walk / Mobility',sets:1,reps:'30 min'}]), false],
      [4, 'Thursday', 'Legs (Quads/Hams/Calves)', JSON.stringify([{name:'Squat',sets:4,reps:'6-8'},{name:'Romanian Deadlift',sets:4,reps:'8-10'},{name:'Leg Press',sets:3,reps:'10-12'},{name:'Leg Curl',sets:3,reps:'12-15'},{name:'Calf Raises',sets:4,reps:'15'}]), true],
      [5, 'Friday', 'Upper Body (Strength/Pump)', JSON.stringify([{name:'Incline Bench Press',sets:3,reps:'8-10'},{name:'Weighted Dips',sets:3,reps:'10-12'},{name:'Chest-Supported Row',sets:3,reps:'10-12'},{name:'Hammer Curls',sets:3,reps:'12'},{name:'Overhead Tricep Ext',sets:3,reps:'12'}]), true],
      [6, 'Saturday', 'Rest Day', JSON.stringify([]), false],
      [7, 'Sunday', 'Rest Day', JSON.stringify([]), false]
    ];
    defaults.forEach(r => prog.appendRow(r));
  }
}

function sheetToObjects(sheet) {
  const data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i]);
    return obj;
  });
}

function callGemini(promptText) {
  const apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) return { error: 'GEMINI_API_KEY not set in Script Properties.' };
  const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + apiKey;
  const payload = {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: { responseMimeType: 'application/json' }
  };
  const res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const json = JSON.parse(res.getContentText());
  try {
    return JSON.parse(json.candidates[0].content.parts[0].text);
  } catch (e) {
    return { raw: res.getContentText() };
  }
}

function doGet(e) {
  const ss = getOrCreateSpreadsheet();
  const action = (e && e.parameter && e.parameter.action) || 'getAll';
  const result = {
    spreadsheetUrl: ss.getUrl(),
    users: sheetToObjects(ss.getSheetByName('Users')),
    program: sheetToObjects(ss.getSheetByName('Master_Program')).map(p => {
      try { p.Exercises = JSON.parse(p.Exercises_JSON); } catch(err) { p.Exercises = []; }
      return p;
    }),
    logs: sheetToObjects(ss.getSheetByName('Session_Logs')).reverse().slice(0, 100),
    adaptations: sheetToObjects(ss.getSheetByName('AI_Adaptations')).reverse().slice(0, 30)
  };
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const ss = getOrCreateSpreadsheet();
  const body = JSON.parse(e.postData.contents);
  const action = body.action;

  if (action === 'registerUser') {
    const prompt = `Calculate personalized fitness targets as strict JSON for this user:
Age: ${body.age}, Height: ${body.height}cm, Weight: ${body.weight}kg, Goal: ${body.goal}, Experience: ${body.experience}, Rest days: ${body.restDays}.
Return JSON with keys: dailyCalories (number), protein_g (number), carbs_g (number), fats_g (number), sleepTarget_hrs (number), shortPlan (string).`;
    const ai = callGemini(prompt);
    const id = 'U' + Date.now();
    ss.getSheetByName('Users').appendRow([
      id, body.name, body.email || '', body.age, body.height, body.weight, body.weight,
      body.goal, body.experience, body.restDays,
      ai.dailyCalories || 2400, ai.protein_g || 160, ai.carbs_g || 260, ai.fats_g || 70, ai.sleepTarget_hrs || 8,
      new Date().toISOString()
    ]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, userId: id, ai })).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'logSession') {
    const id = 'L' + Date.now();
    ss.getSheetByName('Session_Logs').appendRow([
      id, body.date, body.userId, body.userName, body.dayNumber, body.muscleGroup,
      body.status, JSON.stringify(body.weights || {}), body.sleepHours || 0, body.calories || 0,
      body.notes || '', new Date().toISOString()
    ]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, logId: id })).setMimeType(ContentService.MimeType.JSON);
  }

  if (action === 'adaptMissed') {
    const program = sheetToObjects(ss.getSheetByName('Master_Program'));
    const prompt = `A gym friend (${body.userName}) missed their ${body.missedSession} session.
Their preferred rest days: ${body.restDays}.
Recent sleep: ${body.sleepHours}h. Goal: ${body.goal}.
Group master program: ${JSON.stringify(program)}.
Reschedule the missed session into their rest day OR merge key compound lifts into the next group session so they stay synced with the group.
Return strict JSON: { "newScheduleSuggestion": "...", "nutritionTip": "...", "sleepTip": "..." }`;
    const ai = callGemini(prompt);
    const id = 'A' + Date.now();
    ss.getSheetByName('AI_Adaptations').appendRow([
      id, body.userId, body.userName, new Date().toISOString().slice(0,10),
      body.missedSession, ai.newScheduleSuggestion || 'Reschedule to next rest day.',
      ai.nutritionTip || 'Keep protein high today.', ai.sleepTip || 'Aim for 8+ hours tonight.'
    ]);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, adaptation: ai })).setMimeType(ContentService.MimeType.JSON);
  }

  return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unknown action' })).setMimeType(ContentService.MimeType.JSON);
}
