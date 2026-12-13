export interface UploadFileInput {
  buffer: Buffer;
  originalFilename: string;
  mimeType: string;
  fileExtension: string;
}

export interface UploadFileResult {
  path: string;
  url: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
}

export interface StorageService {
  upload(input: UploadFileInput): Promise<UploadFileResult>;
  read(path: string): Promise<Buffer>;
  delete(path: string): Promise<void>;
}
