import { genkit, z } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';
import { config } from '../config';

const ReceiptItemSchema = z.object({
  name: z.string().describe('Name of the purchased item or line on the receipt'),
  amount: z.number().describe('Line amount as a number, without currency symbols'),
});

const ReceiptSchema = z.object({
  merchant: z.string().describe('Merchant or store name'),
  date: z.string().describe('Purchase date in YYYY-MM-DD format'),
  currency: z.string().optional().describe('ISO 4217 currency code such as USD, EUR or NGN'),
  total: z.number().describe('Grand total as a number, without currency symbols'),
  items: z.array(ReceiptItemSchema).describe('Itemized lines on the receipt'),
});

export type ParsedReceipt = z.infer<typeof ReceiptSchema>;

let ai: ReturnType<typeof genkit> | undefined;

function getAI() {
  if (!config.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  if (!ai) {
    ai = genkit({
      plugins: [googleAI({ apiKey: config.geminiApiKey })],
      model: config.geminiModel,
    });
  }

  return ai;
}

export async function parseReceiptWithLLM(
  fileBuffer: Buffer,
  mimeType: string
): Promise<ParsedReceipt> {
  const dataUri = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;

  const { output } = await getAI().generate({
    model: config.geminiModel,
    prompt: [
      {
        text: [
          'You are an expert at reading photographed or scanned receipts.',
          'Extract the merchant name, the purchase date (YYYY-MM-DD), the ISO 4217 currency code when visible,',
          'the grand total and every itemized line with its amount.',
          'Only use values that are visible in the image; never invent data.',
          'If a field is unreadable, return an empty string for text fields or 0 for amounts.',
        ].join(' '),
      },
      { media: { url: dataUri, contentType: mimeType } },
    ],
    output: { schema: ReceiptSchema },
  });

  if (!output) {
    throw new Error('The model did not return structured receipt data.');
  }

  return output;
}
