// Checks that a path is a real file or folder in the user's own scratchpads.
import { lstatSync, realpathSync } from 'node:fs';

/**
 * The details of a path under the scratch root, or null. The path text alone proves nothing, because
 * it can be a link to the repo or the home folder. Claude Code keeps the scratchpads of all sessions
 * under one folder per user.
 */
function realScratchPath(path) {
  try {
    // On a Mac /tmp is itself a link to /private/tmp, so both spellings are fine.
    const temp = realpathSync('/tmp');
    const real = realpathSync(path);
    const isLinked = real !== temp + path.replace(/^(\/private)?\/tmp/, '');
    const isInRoot = real.startsWith(`${temp}/claude-${process.getuid()}/`);
    return !isLinked && isInRoot ? lstatSync(real) : null;
  } catch {
    // The path is missing or can't be read. Docker would create a missing folder.
    return null;
  }
}

/** True for an existing folder in a scratchpad, with no link in its path. */
export const isScratchFolder = (path) => realScratchPath(path)?.isDirectory() ?? false;

/** True for an existing file in a scratchpad, with no link in its path. */
export const isScratchFile = (path) => realScratchPath(path)?.isFile() ?? false;
