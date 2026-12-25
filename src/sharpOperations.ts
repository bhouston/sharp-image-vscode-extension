import * as path from 'node:path';
import * as fs from 'node:fs';
import sharp from 'sharp';
import * as vscode from 'vscode';
import { getOutputPathForConvert, getOutputPathForEdit } from './pathHelpers';

const QUALITY_FORMATS = ['jpeg', 'webp', 'avif', 'tiff', 'jp2', 'heif'];

function getConfig() {
  return vscode.workspace.getConfiguration('sharpImageTools');
}

export interface ConvertOptions {
  silent?: boolean;
}

export async function convertToFormat(uri: vscode.Uri, targetFormat: string, options?: ConvertOptions): Promise<void> {
  const config = getConfig();
  const quality = Math.max(0, Math.min(100, config.get<number | null>('conversionQuality', 95) ?? 95));
  const leaveOriginal = config.get<boolean>('leaveOriginalWhenChangingFormat', false);

  const inputPath = uri.fsPath;
  const outputPath = getOutputPathForConvert(inputPath, targetFormat);

  const formatOptions: Record<string, unknown> = {};
  if (QUALITY_FORMATS.includes(targetFormat)) {
    formatOptions.quality = quality;
  }

  try {
    let pipeline = sharp(inputPath).toFormat(targetFormat as keyof sharp.FormatEnum, formatOptions);

    await pipeline.toFile(outputPath);

    if (!leaveOriginal && inputPath !== outputPath) {
      await fs.promises.unlink(inputPath);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Sharp Image Tools: ${message}`);
    throw err;
  }

  if (!options?.silent) {
    vscode.window.showInformationMessage(`Converted to ${targetFormat}: ${path.basename(outputPath)}`);
  }
}

export type EditOperation = 'rotateCw' | 'rotateCcw' | 'flip' | 'flop' | 'trim' | 'greyscale' | 'negate';

export interface EditOptions {
  silent?: boolean;
}

export async function applyEdit(uri: vscode.Uri, operation: EditOperation, options?: EditOptions): Promise<void> {
  const config = getConfig();
  const leaveOriginal = config.get<boolean>('leaveOriginalWhenEditing', false);
  const editingSuffix = config.get<string | null>('editingSuffix', '-edit') ?? '-edit';

  const inputPath = uri.fsPath;
  const outputPath = getOutputPathForEdit(inputPath, leaveOriginal, editingSuffix);

  try {
    let pipeline = sharp(inputPath);

    switch (operation) {
      case 'rotateCw':
        pipeline = pipeline.rotate(90);
        break;
      case 'rotateCcw':
        pipeline = pipeline.rotate(-90);
        break;
      case 'flip':
        pipeline = pipeline.flip();
        break;
      case 'flop':
        pipeline = pipeline.flop();
        break;
      case 'trim':
        pipeline = pipeline.trim();
        break;
      case 'greyscale':
        pipeline = pipeline.greyscale();
        break;
      case 'negate':
        pipeline = pipeline.negate();
        break;
      default:
        throw new Error(`Unknown operation: ${String(operation)}`);
    }

    // toFile() refuses to overwrite its own input, which is the default (in-place) edit mode.
    await fs.promises.writeFile(outputPath, await pipeline.toBuffer());
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    vscode.window.showErrorMessage(`Sharp Image Tools: ${message}`);
    throw err;
  }

  if (!options?.silent) {
    vscode.window.showInformationMessage(`Edited: ${path.basename(outputPath)}`);
  }
}
