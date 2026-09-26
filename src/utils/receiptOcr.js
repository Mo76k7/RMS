import { createWorker } from 'tesseract.js';

// Regex patterns for Ethiopian digital payment receipts
const REFERENCE_PATTERNS = [
  // Telebirr / Commercial references (e.g., FT24251..., RA12345..., etc.)
  /\b(FT[A-Z0-9]{8,16})\b/i,
  /\b([A-Z]{2}[0-9]{8,14})\b/i,
  // CBE Birr / Bank Transfer transaction IDs (often 10-16 alphanumeric characters)
  /(?:txn|trx|ref|trans|transaction|reference|ቁጥር|መለያ)[:.\s#-]*([A-Z0-9]{8,18})/i,
  // Fallback pattern for pure alphanumeric receipt reference codes
  /\b([A-Z0-9]{10,16})\b/
];

/**
 * Extracts raw text from an uploaded receipt image.
 */
export async function extractReceiptText(imageFile) {
  let worker;
  try {
    worker = await createWorker('eng+amh');
    const { data: { text } } = await worker.recognize(imageFile);
    await worker.terminate();
    return text || '';
  } catch (err) {
    if (worker) await worker.terminate();
    throw err;
  }
}

/**
 * Extracts the transaction reference code from an uploaded receipt image.
 * Returns the extracted reference string, or throws an error if unreadable/invalid.
 */
export async function extractReceiptReference(imageFile) {
  let worker;
  try {
    worker = await createWorker('eng+amh');
    const { data: { text } } = await worker.recognize(imageFile);
    await worker.terminate();

    console.log('[OCR Extracted Text]:', text);

    if (!text || text.trim().length === 0) {
      throw new Error('Image text could not be read. Please upload a clearer screenshot.');
    }

    // Attempt to locate matching reference patterns
    for (const pattern of REFERENCE_PATTERNS) {
      const match = text.match(pattern);
      if (match && match[1]) {
        // Clean up common OCR artifacts
        const cleanRef = match[1].replace(/[^A-Za-z0-9]/g, '').trim().toUpperCase();
        if (cleanRef.length >= 8) {
          return cleanRef;
        }
      }
    }

    throw new Error('No valid transaction reference ID was detected on this receipt.');
  } catch (err) {
    if (worker) await worker.terminate();
    throw err;
  }
}
