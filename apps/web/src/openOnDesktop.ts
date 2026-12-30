import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { EditorId } from "@t3tools/contracts/editor";
import { useAtomValue } from "@effect/atom-react";

import { useRemoteOpenResolution } from "./remoteOpen";
import { serverEnvironment } from "./state/server";
import { useEnvironmentScope } from "./state/session";
import { shellEnvironment } from "./state/shell";
import { useAtomCommand } from "./state/use-atom-command";

// Only these reach the system's default app, so a click can never run a script or a launcher.
const DOCUMENT_EXTENSIONS: ReadonlySet<string> = new Set(
  (
    "pdf ps eps djvu epub mobi doc docx odt rtf xls xlsx ods ppt pptx odp " +
    "png jpg jpeg gif webp avif bmp ico tif tiff heic svg psd xcf " +
    "mp4 mkv webm mov avi m4v mp3 wav ogg opus flac m4a aac " +
    "zip tar gz tgz bz2 xz zst 7z rar"
  ).split(" "),
);

function isDesktopDocument(path: string): boolean {
  const name = path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 && DOCUMENT_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

/** The server lists Neovim first, so it wins wherever it is installed. */
function codeEditor(availableEditors: ReadonlyArray<EditorId>): EditorId {
  return availableEditors.find((editor) => editor !== "file-manager") ?? "file-manager";
}

/**
 * Opens a host file in the user's own apps: folders in the file manager, documents in the file
 * manager and their default app, web pages in the browser, anything else in Neovim. Null when the server is not on this
 * computer, where its windows would open out of sight.
 */
export function useOpenOnDesktop(environmentId: EnvironmentId | null) {
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, { reportFailure: false });
  const canOperateHost = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const remoteOpen = useRemoteOpenResolution(environmentId);
  const configAtom = serverEnvironment.configValueAtom(environmentId);
  const availableEditors = useAtomValue(configAtom, (config) => config?.availableEditors);
  const canReveal = useAtomValue(configAtom, (config) => config?.shellRevealInFileManager === true);

  if (
    environmentId === null ||
    !canOperateHost ||
    !remoteOpen.isResolved ||
    remoteOpen.state.mode !== "local-exec" ||
    !availableEditors?.includes("file-manager")
  ) {
    return null;
  }

  return async (target: {
    readonly path: string;
    readonly isDirectory: boolean;
    readonly line?: number | undefined;
    readonly column?: number | undefined;
  }) => {
    const { path: cwd, line, column } = target;
    if (target.isDirectory) {
      return openInEditor({
        environmentId,
        input: { cwd, editor: "file-manager", position: {} },
      });
    }
    const isWebPage = /\.x?html?$/i.test(cwd);
    if (!isWebPage && !isDesktopDocument(cwd)) {
      const editor = codeEditor(availableEditors);
      // The server passes Neovim `file:12`, which it takes for the name of a new file.
      const position = editor === "nvim" ? {} : { line, column };
      return openInEditor({ environmentId, input: { cwd, editor, position } });
    }
    if (canReveal && !isWebPage) {
      // Revealing first leaves the document's own window on top, and reports a missing file.
      const revealed = await openInEditor({
        environmentId,
        input: { cwd, editor: "file-manager", position: {}, reveal: true },
      });
      if (revealed._tag === "Failure") return revealed;
    }
    return openInEditor({ environmentId, input: { cwd, editor: "file-manager", position: {} } });
  };
}
