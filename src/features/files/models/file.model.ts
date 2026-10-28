export type StorageEndpointKind = "host_pc" | "android_device";

export interface FileEntryNode {
  id: string;
  name: string;
  path: string;
  isDirectory: boolean;
  sizeBytes?: number;
  modifiedAt?: string;
}

export interface FileTransferTask {
  id: string;
  sourceEndpoint: StorageEndpointKind;
  destinationPath: string;
  totalFiles: number;
  progressPercent: number;
}
