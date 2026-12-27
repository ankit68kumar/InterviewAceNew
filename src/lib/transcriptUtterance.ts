function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function appendTranscriptSegment(currentText: string, nextSegment: string): string {
  const current = currentText.trim();
  const next = nextSegment.trim();
  if (!current) return next;
  if (!next) return current;

  const currentWords = current.split(/\s+/);
  const nextWords = next.split(/\s+/);
  const maxOverlap = Math.min(currentWords.length, nextWords.length);

  for (let overlap = maxOverlap; overlap > 0; overlap--) {
    let matches = true;
    for (let i = 0; i < overlap; i++) {
      const currentWord = normalizeWord(currentWords[currentWords.length - overlap + i]);
      const nextWord = normalizeWord(nextWords[i]);
      if (!currentWord || currentWord !== nextWord) {
        matches = false;
        break;
      }
    }

    if (matches) {
      return [...currentWords, ...nextWords.slice(overlap)].join(' ');
    }
  }

  return `${current} ${next}`;
}
