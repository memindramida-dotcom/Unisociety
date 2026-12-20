import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  isFirestoreQuotaPaused,
  logFirestoreError,
  OperationType,
} from '../firebase';
import {
  createLegalConsentRecord,
  LEGAL_CHARTER_VERSION,
  loadLegalConsentRecord,
  persistLegalConsentLocally,
  type LegalConsentRecord,
} from '../config/legalCharterData';

const CONSENT_ID_SAFE_RE = /^[a-zA-Z0-9_\-]+$/;

function buildSafeConsentDocId(receiptId: string): string {
  const cleaned = receiptId.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 96);
  return CONSENT_ID_SAFE_RE.test(cleaned) ? cleaned : `consent-${Date.now()}`;
}

export async function recordLegalConsentWithAuditTrail(
  acceptedBy: string,
  language: string,
  action: 'accepted' | 'withdrawn' = 'accepted'
): Promise<LegalConsentRecord> {
  const localRecord = await createLegalConsentRecord(acceptedBy, language, action);

  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || isFirestoreQuotaPaused()) {
    return localRecord;
  }

  const uid = currentUser.uid;
  const consentDocId = buildSafeConsentDocId(localRecord.receiptId);
  const path = `users/${uid}/legalConsents/${consentDocId}`;

  try {
    // Master Gate check: confirm parent user profile exists before writing immutable subcollection record
    const parentSnap = await getDoc(doc(db, 'users', uid));
    if (!parentSnap.exists()) {
      return localRecord;
    }

    await setDoc(doc(db, 'users', uid, 'legalConsents', consentDocId), {
      ownerId: uid,
      consentId: consentDocId,
      receiptId: localRecord.receiptId,
      charterVersion: localRecord.charterVersion,
      charterContentHash: localRecord.charterContentHash,
      action: localRecord.action,
      acceptedBy: localRecord.acceptedBy,
      language: localRecord.language,
      privacySectionsCount: localRecord.privacySectionsCount,
      termsSectionsCount: localRecord.termsSectionsCount,
      createdAt: serverTimestamp(),
    });

    const syncedRecord: LegalConsentRecord = {
      ...localRecord,
      storageMode: 'cloud-firestore',
      cloudDocumentId: consentDocId,
    };
    persistLegalConsentLocally(syncedRecord);
    return syncedRecord;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, path);
    return localRecord;
  }
}

export async function loadLatestLegalConsentRecord(): Promise<LegalConsentRecord | null> {
  const localRecord = loadLegalConsentRecord();
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified || isFirestoreQuotaPaused()) {
    return localRecord;
  }

  const uid = currentUser.uid;
  const colPath = `users/${uid}/legalConsents`;

  try {
    const q = query(
      collection(db, 'users', uid, 'legalConsents'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(1)
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      return localRecord;
    }

    const docSnap = snap.docs[0];
    const data = docSnap.data() as {
      receiptId?: string;
      charterVersion?: string;
      charterContentHash?: string;
      action?: 'accepted' | 'withdrawn';
      acceptedBy?: string;
      language?: string;
      privacySectionsCount?: number;
      termsSectionsCount?: number;
      createdAt?: Timestamp;
    };

    const serverIso =
      data.createdAt && typeof data.createdAt.toDate === 'function'
        ? data.createdAt.toDate().toISOString()
        : localRecord?.acceptedAtIso || new Date().toISOString();

    const cloudRecord: LegalConsentRecord = {
      charterVersion: data.charterVersion || LEGAL_CHARTER_VERSION,
      charterContentHash: data.charterContentHash || '',
      action: data.action === 'withdrawn' ? 'withdrawn' : 'accepted',
      acceptedAtIso: serverIso,
      acceptedBy: data.acceptedBy || 'UniSociety Member',
      language: data.language || 'th',
      receiptId: data.receiptId || docSnap.id,
      privacySectionsCount:
        typeof data.privacySectionsCount === 'number' ? data.privacySectionsCount : 8,
      termsSectionsCount:
        typeof data.termsSectionsCount === 'number' ? data.termsSectionsCount : 10,
      storageMode: 'cloud-firestore',
      cloudDocumentId: docSnap.id,
    };

    // Keep whichever record is newer (e.g., if user consented locally right before cloud hydration)
    if (
      localRecord &&
      new Date(localRecord.acceptedAtIso).getTime() > new Date(cloudRecord.acceptedAtIso).getTime()
    ) {
      return localRecord;
    }

    persistLegalConsentLocally(cloudRecord);
    return cloudRecord;
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, colPath);
    return localRecord;
  }
}

export function buildConsentCertificateText(record: LegalConsentRecord): string {
  return [
    '====================================================================',
    'UNISOCIETY LEGAL & TRUST CHARTER — VERIFIED DIGITAL CONSENT RECEIPT',
    'Copyright © 2026 Ms. Ramida Moonchai. All Rights Reserved.',
    '====================================================================',
    `Status / Action      : ${record.action.toUpperCase()}`,
    `Charter Version      : v${record.charterVersion}`,
    `Receipt ID           : ${record.receiptId}`,
    `Accepted By          : ${record.acceptedBy}`,
    `Timestamp (UTC ISO)  : ${record.acceptedAtIso}`,
    `Language             : ${record.language}`,
    `Covered Scope        : Privacy Policy (${record.privacySectionsCount} Sections) + Terms of Service (${record.termsSectionsCount} Sections)`,
    `SHA-256 Content Hash : ${record.charterContentHash || 'N/A'}`,
    `Audit Storage Mode   : ${record.storageMode === 'cloud-firestore' ? 'Immutable Cloud Audit Trail (Firestore Server Timestamp)' : 'Local Device Verification Record'}`,
    record.cloudDocumentId ? `Cloud Audit Doc ID   : ${record.cloudDocumentId}` : '',
    '====================================================================',
  ]
    .filter(Boolean)
    .join('\n');
}
