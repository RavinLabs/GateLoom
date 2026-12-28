interface RsPreviewTabProps {
  activePath: string | null;
  githubUrl: string | null;
  activeContent: string | null;
  activeLines: string[];
  activeFlagged?: Set<number>;
}
export function RsPreviewTab({ activePath, githubUrl, activeContent, activeLines, activeFlagged }: RsPreviewTabProps) {
  return (
              <div>
                <div className="section-head">
                  <code style={{ fontSize: 12 }}>{activePath ?? '—'}</code>
                  {githubUrl && (
                    <a className="btn btn-ghost" href={githubUrl} target="_blank" rel="noreferrer">
                      Open on GitHub
                    </a>
                  )}
                </div>
                {activeContent !== null ? (
                  <div className="rs-preview" role="region" aria-label={`Preview of ${activePath}`}>
                    {activeLines.map((line, i) => {
                      const lineNo = i + 1;
                      const flagged = activeFlagged?.has(lineNo);
                      return (
                        <div key={i} className={`rs-preview-line ${flagged ? 'rs-line-flagged' : ''}`}>
                          <span className="rs-preview-lineno">{lineNo}</span>
                          <span className="rs-preview-text">{line || ' '}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="muted">Select a file in the Files tab.</p>
                )}
                {activeFlagged && activeFlagged.size > 0 && (
                  <p className="muted" style={{ marginTop: 8 }}>
                    Highlighted lines have findings ({[...activeFlagged].join(', ')}).
                  </p>
                )}
              </div>
  );
}
