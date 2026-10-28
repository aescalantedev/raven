import { Channel } from "@tauri-apps/api/core";
import type {
  AndroidDirectoryListing,
  AndroidPathMetadata,
  FileTransferDirection,
  FileTransferProgress,
  FsEntryKind,
  IpcResult,
  LocalDirectoryListing,
} from "./contracts";
import { invokeIpcCommand } from "./tauriClient";

/**
 * Centralized frontend IPC service for the Android & Local PC File Explorer.
 */
export const filesIpcService = {
  async listAndroidDirectory(
    path: string,
    serial?: string | null,
  ): Promise<IpcResult<AndroidDirectoryListing>> {
    return invokeIpcCommand<AndroidDirectoryListing>("list_android_directory", {
      path,
      serial: serial ?? null,
    });
  },

  async getAndroidPathMetadata(
    path: string,
    serial?: string | null,
  ): Promise<IpcResult<AndroidPathMetadata>> {
    return invokeIpcCommand<AndroidPathMetadata>("get_android_path_metadata", {
      path,
      serial: serial ?? null,
    });
  },

  async createAndroidDirectory(
    parentPath: string,
    folderName: string,
    serial?: string | null,
  ): Promise<IpcResult<string>> {
    return invokeIpcCommand<string>("create_android_directory", {
      parentPath,
      folderName,
      serial: serial ?? null,
    });
  },

  async renameAndroidEntry(
    sourcePath: string,
    newName: string,
    allowOverwrite: boolean,
    serial?: string | null,
  ): Promise<IpcResult<string>> {
    return invokeIpcCommand<string>("rename_android_entry", {
      sourcePath,
      newName,
      allowOverwrite,
      serial: serial ?? null,
    });
  },

  async deleteAndroidEntry(
    targetPath: string,
    kind: FsEntryKind,
    serial?: string | null,
  ): Promise<IpcResult<void>> {
    return invokeIpcCommand<void>("delete_android_entry", {
      targetPath,
      kind,
      serial: serial ?? null,
    });
  },

  async listLocalDirectory(
    path?: string | null,
  ): Promise<IpcResult<LocalDirectoryListing>> {
    return invokeIpcCommand<LocalDirectoryListing>("list_local_directory", {
      path: path ?? null,
    });
  },

  async pickUploadFile(): Promise<IpcResult<string | null>> {
    return invokeIpcCommand<string | null>("pick_upload_file");
  },

  async transferFile(
    params: {
      direction: FileTransferDirection;
      sourcePath: string;
      destinationDir: string;
      allowOverwrite: boolean;
      serial?: string | null;
    },
    onProgress?: (progress: FileTransferProgress) => void,
  ): Promise<IpcResult<FileTransferProgress>> {
    const channel = new Channel<FileTransferProgress>();
    if (onProgress) {
      channel.onmessage = (msg) => {
        onProgress(msg);
      };
    }

    return invokeIpcCommand<FileTransferProgress>("transfer_device_file", {
      direction: params.direction,
      sourcePath: params.sourcePath,
      destinationDir: params.destinationDir,
      allowOverwrite: params.allowOverwrite,
      serial: params.serial ?? null,
      onProgress: channel,
    });
  },

  async cancelTransfer(): Promise<IpcResult<boolean>> {
    return invokeIpcCommand<boolean>("cancel_file_transfer");
  },
};
