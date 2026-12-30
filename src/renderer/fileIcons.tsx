import React, { useEffect, useReducer } from 'react';

type IconSize = 'list' | 'desktop';

const cache = new Map<string, string>();

/** Looks up the icons Finder or Explorer shows for these files. */
export function useFileIcons(
  paths: string[],
  size: IconSize
): (filePath: string) => string | undefined {
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  const wanted = paths.join('\n');

  useEffect(() => {
    const missing = wanted.split('\n').filter((p) => p && !cache.has(`${size}:${p}`));
    if (missing.length === 0) return;
    let mounted = true;
    void window.sweepie.getFileIcons(missing, size).then((icons) => {
      for (const [filePath, icon] of Object.entries(icons)) cache.set(`${size}:${filePath}`, icon);
      if (mounted) redraw();
    });
    return () => {
      mounted = false;
    };
  }, [wanted, size]);

  return (filePath) => cache.get(`${size}:${filePath}`);
}

export const FileIcon: React.FC<{ src: string | undefined }> = ({ src }) => (
  <span className="file-icon">{src && <img src={src} alt="" draggable={false} />}</span>
);
