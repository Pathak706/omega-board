import Anthropic from '@anthropic-ai/sdk';
import { config } from '../config/index.js';
import fs from 'fs';
import path from 'path';

// ============================================================================
// TYPES
// ============================================================================

export interface ExtractedActivity {
  type: string;
  subject: string;
  description: string | null;
  date: string | null;
  channel: string | null;
  duration: number | null;
  outcome: string | null;
  confidence: number;
}

export interface ExtractedContact {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  type: string;
  notes: string | null;
  confidence: number;
}

export interface ExtractedInvestment {
  amount: number;
  amountRaw: string;
  productName: string | null;
  date: string | null;
  notes: string | null;
  confidence: number;
}

export interface ExtractedServiceTask {
  title: string;
  type: string;
  priority: string;
  dueDate: string | null;
  description: string | null;
  confidence: number;
}

export interface ExtractedDeal {
  name: string;
  type: string;
  value: number | null;
  valueRaw: string | null;
  stage: string;
  confidence: number;
}

export interface DiaryExtraction {
  rawTranscription: string;
  activity: ExtractedActivity;
  contacts: ExtractedContact[];
  investments: ExtractedInvestment[];
  serviceTasks: ExtractedServiceTask[];
  deals: ExtractedDeal[];
  warnings: string[];
}

// ============================================================================
// EXTRACTION PROMPT
// ============================================================================

const EXTRACTION_PROMPT = `You are a data extraction assistant for a wealth management CRM in India.
You will receive one or more files (photographs of handwritten diary notes, PDFs, or documents) from a financial advisor's meeting.
The notes may be in English, Hindi (Devanagari script), or Hinglish (Hindi written in Roman/English script).
If multiple files are provided, treat them as pages of the same diary entry and combine all information into a single extraction.

Extract ALL structured data you can identify. For each piece of data, provide a confidence score (0.0-1.0) where 1.0 means you are certain and below 0.5 means very uncertain.

AMOUNT PARSING RULES (all amounts are in INR unless explicitly stated otherwise):
- "2 Cr" or "2 crore" = 20000000
- "50 L" or "50 lakh" = 5000000
- "25K" = 25000
- "₹25,000" = 25000
- Convert all amounts to a plain number in INR

LANGUAGE HANDLING:
- Transliterate Hindi/Hinglish names and text to English for all field values
- Keep the rawTranscription as close to the original text as possible (including Hindi words written in Roman script)

Return ONLY a valid JSON object (no markdown, no code fences) with this exact structure:
{
  "rawTranscription": "Full text transcription of all handwritten notes, preserving original language",
  "activity": {
    "type": "MEETING",
    "subject": "brief subject line summarizing the meeting/interaction",
    "description": "detailed description extracted from notes",
    "date": "YYYY-MM-DD or null if not found",
    "channel": "F2F",
    "duration": null,
    "outcome": "outcome or next steps if mentioned, or null",
    "confidence": 0.85
  },
  "contacts": [
    {
      "firstName": "extracted first name",
      "lastName": "extracted last name or empty string if unknown",
      "email": "email or null",
      "phone": "phone number or null",
      "type": "CLIENT",
      "notes": "any context about this person from the notes",
      "confidence": 0.9
    }
  ],
  "investments": [
    {
      "amount": 2000000,
      "amountRaw": "20 lakh",
      "productName": "product name if mentioned or null",
      "date": "YYYY-MM-DD or null",
      "notes": "any context about this investment",
      "confidence": 0.8
    }
  ],
  "serviceTasks": [
    {
      "title": "action item or follow-up task",
      "type": "PORTFOLIO_REVIEW",
      "priority": "MEDIUM",
      "dueDate": "YYYY-MM-DD or null",
      "description": "details about the task",
      "confidence": 0.7
    }
  ],
  "deals": [
    {
      "name": "deal name or description",
      "type": "INVESTMENT",
      "value": 5000000,
      "valueRaw": "50 lakh",
      "stage": "SOURCING",
      "confidence": 0.6
    }
  ],
  "warnings": ["any text you could not read clearly", "any ambiguous interpretations you made"]
}

VALID ENUM VALUES:
- activity.type: CALL, EMAIL, MEETING, NOTE, TASK, SITE_VISIT (default to MEETING for diary notes)
- activity.channel: ONLINE, OFFLINE, F2F (default to F2F for physical diary notes)
- contacts[].type: CLIENT, PROSPECT_CLIENT, INVESTOR, FOUNDER, PARTNER, ADVISOR, OTHER
- investments[].productName: look for mentions of mutual funds, insurance, SIP, STP, SWP, term plans, health insurance, loans
- serviceTasks[].type: PORTFOLIO_REVIEW, GOAL_TRACKING, GAP_ANALYSIS, CASH_FLOW_REVIEW, GENERAL
- serviceTasks[].priority: LOW, MEDIUM, HIGH
- deals[].type: INVESTMENT, FUNDRAISING, CO_INVESTMENT, SECONDARY, EXIT
- deals[].stage: SOURCING, SCREENING, DUE_DILIGENCE, IC_REVIEW, TERM_SHEET, NEGOTIATION, CLOSING

RULES:
1. If a section has no data, return an empty array for that section.
2. Always include the rawTranscription.
3. Default activity type to "MEETING" and channel to "F2F" if not clearly indicated otherwise.
4. Extract follow-up items, action items, and "next steps" as serviceTasks.
5. If you see investment amounts with product names, create entries in both investments[] and potentially deals[].
6. For contact names, try to split into firstName and lastName. If only one name is given, put it in firstName and leave lastName as empty string.
7. Phone numbers: preserve the original format (with country code if present).`;

// ============================================================================
// FILE TYPE HELPERS
// ============================================================================

type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
type DocMediaType = 'application/pdf';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.heic']);
const PDF_EXTENSIONS = new Set(['.pdf']);

function getImageMediaType(ext: string): ImageMediaType {
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  return 'image/jpeg'; // jpg, jpeg, heic (converted)
}

function isImageFile(filePath: string): boolean {
  return IMAGE_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

function isPdfFile(filePath: string): boolean {
  return PDF_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

// ============================================================================
// EXTRACTION FUNCTION (supports multiple files: images + PDFs)
// ============================================================================

export async function extractFromDiaryFiles(filePaths: string[]): Promise<DiaryExtraction> {
  if (!config.anthropicApiKey) {
    throw new Error('ANTHROPIC_API_KEY is not configured. Add it to your .env file.');
  }

  if (filePaths.length === 0) {
    throw new Error('No files provided for extraction');
  }

  const client = new Anthropic({ apiKey: config.anthropicApiKey });

  // Build content blocks for each file
  const contentBlocks: any[] = [];

  for (const filePath of filePaths) {
    const absolutePath = path.resolve(filePath);
    const fileData = fs.readFileSync(absolutePath);
    const base64Data = fileData.toString('base64');
    const ext = path.extname(filePath).toLowerCase();

    if (isPdfFile(filePath)) {
      contentBlocks.push({
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf' as DocMediaType,
          data: base64Data,
        },
      });
    } else if (isImageFile(filePath)) {
      contentBlocks.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: getImageMediaType(ext),
          data: base64Data,
        },
      });
    }
    // Skip unsupported file types silently
  }

  if (contentBlocks.length === 0) {
    throw new Error('No supported files found (images or PDFs)');
  }

  // Add the extraction prompt as the final text block
  contentBlocks.push({
    type: 'text',
    text: EXTRACTION_PROMPT,
  });

  const response = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    messages: [{
      role: 'user',
      content: contentBlocks,
    }],
  });

  const textBlock = response.content.find((b) => b.type === 'text');
  if (!textBlock || textBlock.type !== 'text') {
    throw new Error('No text response from Claude API');
  }

  const jsonStr = textBlock.text;
  // Strip markdown code fences if present
  const cleaned = jsonStr.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '');

  try {
    return JSON.parse(cleaned) as DiaryExtraction;
  } catch {
    throw new Error(`Failed to parse Claude response as JSON: ${cleaned.substring(0, 200)}...`);
  }
}
