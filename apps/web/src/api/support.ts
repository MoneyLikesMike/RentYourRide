import { apiFetch } from './http';

export type CreateSupportCaseBody = {
  topic: string;
  message: string;
  bookingId?: string;
  photoUrls?: string[];
  kind?: string;
};

export type CreateSupportCaseResult = {
  caseNumber: string;
};

export async function createSupportCase(
  body: CreateSupportCaseBody,
): Promise<CreateSupportCaseResult> {
  return apiFetch<CreateSupportCaseResult>('v1/support/cases', {
    method: 'POST',
    json: body,
  });
}

export type UploadSupportPhotoResult = {
  url: string;
};

export async function uploadSupportPhoto(file: File): Promise<UploadSupportPhotoResult> {
  const form = new FormData();
  form.append('file', file, file.name || 'photo.jpg');
  return apiFetch<UploadSupportPhotoResult>('v1/support/photos', {
    method: 'POST',
    body: form,
  });
}