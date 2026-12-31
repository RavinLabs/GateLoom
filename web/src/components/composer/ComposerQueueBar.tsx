import { useRef, useState } from 'react';
import { ArrowUp, Check, GripVertical, ListEnd, Pencil, Undo2, X } from 'lucide-react';
import type { Attachment } from './ComposerDock.tsx';
import './composerQueue.css';

export interface QueuedPrompt {
  id: string;
  text: string;
  attachments: Attachment[];
  createdAt: number;
}

interface ComposerQueueBarProps {
  items: QueuedPrompt[];
  busy: boolean;
  onReorder: (fromIndex: number, toIndex: number) => void;
  onSteer: (id: string) => void;
  onUndo: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

export function ComposerQueueBar({
  items,
  busy,
  onReorder,
  onSteer,
  onUndo,
  onEdit,
  onRemove,
  onClear,
}: ComposerQueueBarProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const dragIdxRef = useRef<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{ idx: number; pos: 'before' | 'after' } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  if (items.length === 0) return null;

  const commitEdit = (id: string) => {
    const trimmed = draft.trim();
    if (trimmed) onEdit(id, trimmed);
    setEditingId(null);
    setDraft('');
  };

  return (
    <div className="cq-wrap" aria-label="Queued messages">
      <div className="cq-panel">
        <div className="cq-head">
          <div className="cq-head-left">
            <span className="cq-badge">
              <ListEnd size={11} />
              Queue ({items.length})
            </span>
            <span className="cq-hint">
              {busy
                ? 'Drag to reorder · Steer interrupts current turn'
                : 'Paused · Click Steer to run or drag to reorder'}
            </span>
          </div>
          <button
            type="button"
            className="cq-clear"
            onClick={onClear}
            title="Clear all queued messages"
          >
            Clear
          </button>
        </div>
        <div className="cq-list">
          {items.map((item, idx) => {
            const isEditing = editingId === item.id;
            const isDragging = dragIdx === idx;
            const isDropBefore = dropTarget?.idx === idx && dropTarget.pos === 'before';
            const isDropAfter = dropTarget?.idx === idx && dropTarget.pos === 'after';
            const cls = [
              'cq-item',
              isDragging ? 'cq-item-dragging' : '',
              isDropBefore ? 'cq-item-drop-before' : '',
              isDropAfter ? 'cq-item-drop-after' : '',
            ]
              .filter(Boolean)
              .join(' ');
            return (
              <div
                key={item.id}
                className={cls}
                data-queue-id={item.id}
                draggable={!isEditing}
                onDragStart={(e) => {
                  dragIdxRef.current = idx;
                  setDragIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', item.id);
                }}
                onDragOver={(e) => {
                  const activeDrag = dragIdxRef.current ?? dragIdx;
                  if (activeDrag === null || activeDrag === idx) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                  setDropTarget({ idx, pos });
                }}
                onDragLeave={() => {
                  setDropTarget((cur) => (cur?.idx === idx ? null : cur));
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from =
                    dragIdxRef.current ??
                    dragIdx ??
                    items.findIndex((it) => it.id === e.dataTransfer?.getData?.('text/plain'));
                  if (from !== null && from >= 0 && from !== idx) {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const after =
                      Number.isFinite(e.clientY) && rect.height > 0
                        ? e.clientY >= rect.top + rect.height / 2
                        : from < idx;
                    let toIndex = after ? idx + 1 : idx;
                    if (from < toIndex) toIndex -= 1;
                    if (toIndex !== from) onReorder(from, toIndex);
                  }
                  dragIdxRef.current = null;
                  setDragIdx(null);
                  setDropTarget(null);
                }}
                onDragEnd={() => {
                  dragIdxRef.current = null;
                  setDragIdx(null);
                  setDropTarget(null);
                }}
              >
                <span className="cq-drag-handle" title="Drag to reorder" aria-hidden="true">
                  <GripVertical size={12} />
                </span>
                <span className="cq-index">#{idx + 1}</span>
                <div className="cq-body">
                  {isEditing ? (
                    <input
                      type="text"
                      className="cq-edit-input"
                      aria-label="Edit queued message"
                      value={draft}
                      autoFocus
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitEdit(item.id);
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          setEditingId(null);
                          setDraft('');
                        }
                      }}
                    />
                  ) : (
                    <>
                      <span className="cq-text" title={item.text}>
                        {item.text || '(attachments only)'}
                      </span>
                      {item.attachments.length > 0 && (
                        <span className="cq-att">
                          {item.attachments.map((a) => a.name).join(', ')}
                        </span>
                      )}
                    </>
                  )}
                </div>
                <div className="cq-actions">
                  {isEditing ? (
                    <>
                      <button
                        type="button"
                        className="cq-btn"
                        aria-label="Save edit"
                        title="Save (Enter)"
                        onClick={() => commitEdit(item.id)}
                      >
                        <Check size={12} style={{ color: '#4ade80' }} />
                      </button>
                      <button
                        type="button"
                        className="cq-btn"
                        aria-label="Cancel edit"
                        title="Cancel (Esc)"
                        onClick={() => {
                          setEditingId(null);
                          setDraft('');
                        }}
                      >
                        <X size={12} />
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="cq-btn cq-btn-steer"
                        aria-label={`Steer message ${idx + 1}`}
                        title={busy ? 'Interrupt current run and send this now' : 'Run this message now'}
                        onClick={() => onSteer(item.id)}
                      >
                        <ArrowUp size={10} />
                        <span>{busy ? 'Steer' : 'Run'}</span>
                      </button>
                      <button
                        type="button"
                        className="cq-btn"
                        aria-label={`Undo queued message ${idx + 1}`}
                        title="Pull back into composer input"
                        onClick={() => onUndo(item.id)}
                      >
                        <Undo2 size={12} />
                      </button>
                      <button
                        type="button"
                        className="cq-btn"
                        aria-label={`Edit queued message ${idx + 1}`}
                        title="Edit queued message"
                        onClick={() => {
                          setEditingId(item.id);
                          setDraft(item.text);
                        }}
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        className="cq-btn cq-btn-del"
                        aria-label={`Remove queued message ${idx + 1}`}
                        title="Remove from queue"
                        onClick={() => onRemove(item.id)}
                      >
                        <X size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
