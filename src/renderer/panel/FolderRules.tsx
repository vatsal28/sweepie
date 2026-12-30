import React, { useRef, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import type { SortRule } from '../../core/types';
import { AnswerButtons, buttonLabel, isWindows } from '../platform';

export const DEFAULT_RULES: SortRule[] = [
  {
    category: 'Screenshots',
    extensions: ['.png', '.jpg', '.jpeg', '.webp'],
    namePrefixes: ['screenshot', 'capture', 'snip', 'screen shot', 'recording']
  },
  {
    category: 'Images',
    extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.ico', '.heic', '.avif']
  },
  {
    category: 'Documents',
    extensions: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.md', '.rtf', '.csv', '.odt']
  },
  {
    category: 'Installers',
    extensions: ['.exe', '.msi', '.msix', '.appx', '.dmg', '.pkg']
  },
  {
    category: 'Archives',
    extensions: ['.zip', '.7z', '.rar', '.tar', '.gz', '.bz2', '.xz']
  },
  {
    category: 'Media',
    extensions: ['.mp4', '.mov', '.mkv', '.avi', '.webm', '.mp3', '.wav', '.flac', '.m4a', '.ogg']
  },
  {
    category: 'Code & Data',
    extensions: ['.json', '.yaml', '.yml', '.xml', '.sql', '.js', '.ts', '.tsx', '.jsx', '.py', '.html', '.css', '.ps1', '.sh']
  }
];

function parseExtensionsInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[,\s]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
        .map((ext) => (ext.startsWith('.') ? ext : `.${ext}`))
    )
  );
}

function parsePrefixesInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

/** Adding to a folder that already has a rule extends that rule instead of listing it twice. */
function mergeRule(rules: SortRule[], added: SortRule): SortRule[] {
  const isSame = (rule: SortRule) => rule.category.toLowerCase() === added.category.toLowerCase();
  const existing = rules.find(isSame);
  if (!existing) return [added, ...rules];
  const prefixes = [...new Set([...(existing.namePrefixes ?? []), ...(added.namePrefixes ?? [])])];
  const merged: SortRule = {
    ...existing,
    extensions: [...new Set([...existing.extensions, ...added.extensions])],
    ...(prefixes.length > 0 ? { namePrefixes: prefixes } : {})
  };
  return rules.map((rule) => (rule === existing ? merged : rule));
}

function describeRule({ extensions, namePrefixes = [] }: SortRule): string {
  const types = extensions.map((ext) => ext.slice(1)).join(', ');
  const names = namePrefixes.length > 0 ? `names starting with ${namePrefixes.join(', ')}` : '';
  return [types, names].filter(Boolean).join('; ');
}

interface FolderRulesProps {
  rules: SortRule[];
  onChange: (rules: SortRule[]) => void;
  onRestoreDefaults: () => void;
}

export const FolderRules: React.FC<FolderRulesProps> = ({ rules, onChange, onRestoreDefaults }) => {
  const [selected, setSelected] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const sheet = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);

  const openSheet = () => {
    form.current?.reset();
    setProblem(null);
    sheet.current?.showModal();
  };

  const addRule = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const category = String(fields.get('folder')).trim();
    const extensions = parseExtensionsInput(String(fields.get('types')));
    const namePrefixes = parsePrefixesInput(String(fields.get('names')));
    if (!category) return setProblem('Give the folder a name.');
    if (extensions.length === 0 && namePrefixes.length === 0) {
      return setProblem('Add a file type or the start of a name.');
    }
    onChange(
      mergeRule(rules, { category, extensions, ...(namePrefixes.length > 0 ? { namePrefixes } : {}) })
    );
    setSelected(category);
    sheet.current?.close();
  };

  return (
    <div className="rules">
      <div className="rules-list" role="listbox" aria-label="Folders">
        {rules.map((rule) => (
          <button
            key={rule.category}
            type="button"
            role="option"
            aria-selected={selected === rule.category}
            onClick={() => setSelected(rule.category)}
          >
            <span>{rule.category}</span>
            <span className="rule-types">{describeRule(rule)}</span>
          </button>
        ))}
      </div>
      <div className="rules-bar">
        <button type="button" className="icon-btn" aria-label="Add folder" onClick={openSheet}>
          <Plus size={14} />
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label="Remove folder"
          disabled={!rules.some((rule) => rule.category === selected)}
          onClick={() => onChange(rules.filter((rule) => rule.category !== selected))}
        >
          {isWindows() ? <Trash2 size={14} /> : <Minus size={14} />}
        </button>
        <button type="button" className="btn" onClick={onRestoreDefaults}>
          {buttonLabel('Restore Defaults')}
        </button>
      </div>

      <dialog ref={sheet} className="sheet" aria-label="Add a folder">
        <form ref={form} onSubmit={addRule}>
          <label>
            <span>Folder</span>
            <input name="folder" type="text" placeholder="RAW Photos" autoFocus />
          </label>
          <label>
            <span>File types</span>
            <input name="types" type="text" placeholder="arw, dng" />
          </label>
          <label>
            <span>Names starting with</span>
            <input name="names" type="text" placeholder="invoice, receipt" />
          </label>
          {problem && <p role="alert">{problem}</p>}
          <div className="sheet-buttons">
            <AnswerButtons>
              <button type="button" className="btn" onClick={() => sheet.current?.close()}>
                Cancel
              </button>
              <button type="submit" className="btn btn-default">
                Add
              </button>
            </AnswerButtons>
          </div>
        </form>
      </dialog>
    </div>
  );
};
