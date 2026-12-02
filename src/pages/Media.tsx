import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useStore } from '../lib/store';
import { addClock, addTextSlide, addWebPage, deleteMedia, updateMedia, uploadFile } from '../lib/actions';
import { formatDuration } from '../lib/schedule';
import type { Media, MediaKind, SlideTheme, TextContent } from '../lib/types';
import { Stage } from '../components/Stage';
import { Slide } from '../components/Slide';
import { Button, EmptyState, SegmentedControl, Sheet, TextArea, TextField } from '../ui/adspace';
import { IconClock, IconGlobe, IconText, IconUpload } from '../ui/icons';
import { toast } from '../ui/toast';
import { useFlip } from '../ui/useFlip';

const KIND_LABEL: Record<MediaKind, string> = { image: 'Image', video: 'Video', web: 'Web page', text: 'Slide', clock: 'Clock' };
const THEMES: { value: SlideTheme; label: string }[] = [
  { value: 'midnight', label: 'Night' },
  { value: 'blue', label: 'Cobalt' },
  { value: 'sunbeam', label: 'Sunbeam' },
  { value: 'paper', label: 'Paper' },
  { value: 'green', label: 'Green' },
  { value: 'orange', label: 'Orange' },
];

type Filter = 'all' | 'slides' | 'files' | 'web';

export function MediaPage() {
  const state = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<string | null>(null);
  const [newSlide, setNewSlide] = useState(false);
  const [newWeb, setNewWeb] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [dragging, setDragging] = useState(false);

  const shown = state.media.filter((m) =>
    filter === 'all' ? true : filter === 'slides' ? m.kind === 'text' || m.kind === 'clock' : filter === 'files' ? m.kind === 'image' || m.kind === 'video' : m.kind === 'web',
  );
  const grid = useFlip<HTMLDivElement>(shown.map((m) => m.id).join());
  const usage = (id: string) => state.playlists.filter((p) => p.items.some((i) => i.mediaId === id)).length;
  const editingMedia = state.media.find((m) => m.id === editing);

  async function onFiles(files: FileList | null) {
    if (!files) return;
    const list = Array.from(files).filter((f) => f.type.startsWith('image/') || f.type.startsWith('video/'));
    const skipped = files.length - list.length;
    if (!list.length) return toast('Only images and videos can be uploaded');
    setUploading(list.length);
    for (const f of list) {
      await uploadFile(f);
      setUploading((n) => n - 1);
    }
    toast(`Uploaded ${list.length} file${list.length > 1 ? 's' : ''}${skipped ? ` · skipped ${skipped} that weren't images or video` : ''}`);
  }

  return (
    <div
      className={`page${dragging ? ' is-dropping' : ''}`}
      onDragEnter={(e) => e.dataTransfer.types.includes('Files') && setDragging(true)}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        onFiles(e.dataTransfer.files);
      }}
    >
      <header className="page-head">
        <div>
          <h1>Media</h1>
          <p className="page-sub">Drop images or videos anywhere on this page to upload them.</p>
        </div>
        <div className="row-gap wrap">
          <Button
            icon={<IconClock />}
            onClick={() => {
              addClock();
              toast('Clock added to the library');
            }}
          >
            Clock
          </Button>
          <Button icon={<IconGlobe />} onClick={() => setNewWeb(true)}>Web page</Button>
          <Button icon={<IconText />} onClick={() => setNewSlide(true)}>New slide</Button>
          <Button variant="filled" icon={<IconUpload />} onClick={() => fileRef.current?.click()} disabled={uploading > 0}>
            {uploading > 0 ? `Uploading ${uploading}…` : 'Upload'}
          </Button>
          <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
        </div>
      </header>

      <div className="toolbar">
        <SegmentedControl<Filter>
          label="Filter"
          value={filter}
          onChange={setFilter}
          options={[{ value: 'all', label: 'All' }, { value: 'slides', label: 'Slides' }, { value: 'files', label: 'Images & video' }, { value: 'web', label: 'Web' }]}
        />
        <span className="muted small" aria-live="polite">{shown.length} items</span>
      </div>

      {shown.length === 0 ? (
        <EmptyState title="Nothing here yet" body="Add a slide, upload a file or add a web page to see it in this view." />
      ) : (
        <div className="media-grid stagger" ref={grid} aria-busy={uploading > 0}>
          {shown.map((m) => (
            <button key={m.id} data-flip={m.id} type="button" className="media-card" onClick={() => setEditing(m.id)}>
              <Stage>
                <Slide media={m} />
              </Stage>
              <div className="media-meta">
                <div className="media-name">{m.name}</div>
                <div className="media-sub">
                  {KIND_LABEL[m.kind]} · {formatDuration(m.duration)} · {usage(m.id) ? `In ${usage(m.id)} playlist${usage(m.id) > 1 ? 's' : ''}` : 'Not used'}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {createPortal(
        <div className={`drop-overlay${dragging ? ' is-active' : ''}`} aria-hidden="true">
          <div className="drop-card">
            <IconUpload />
            <span>Drop to upload</span>
          </div>
        </div>,
        document.body,
      )}

      {editingMedia && <EditMediaSheet media={editingMedia} onClose={() => setEditing(null)} />}
      {newSlide && <SlideSheet onClose={() => setNewSlide(false)} />}
      {newWeb && <WebSheet onClose={() => setNewWeb(false)} />}
    </div>
  );
}

function TextEditor({ value, onChange }: { value: TextContent; onChange: (t: TextContent) => void }) {
  const set = (patch: Partial<TextContent>) => onChange({ ...value, ...patch });
  return (
    <>
      <div className="ads-field">
        <span className="ads-field-label">Layout</span>
        <SegmentedControl
          label="Layout"
          value={value.layout}
          onChange={(layout) => set({ layout })}
          options={[{ value: 'hero', label: 'Headline' }, { value: 'list', label: 'List' }]}
        />
      </div>
      <div className="ads-field">
        <span className="ads-field-label">Theme · {THEMES.find((t) => t.value === value.theme)?.label}</span>
        <div className="swatches" role="radiogroup" aria-label="Theme">
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={value.theme === t.value}
              aria-label={t.label}
              title={t.label}
              className={`swatch theme-${t.value}`}
              onClick={() => set({ theme: t.value })}
            />
          ))}
        </div>
      </div>
      <TextField label="Eyebrow" value={value.eyebrow} onChange={(e) => set({ eyebrow: e.target.value })} />
      <TextField label="Headline" value={value.headline} onChange={(e) => set({ headline: e.target.value })} />
      <TextArea
        label={value.layout === 'list' ? 'Items, one per line (Name — price)' : 'Body'}
        rows={value.layout === 'list' ? 5 : 3}
        value={value.body}
        onChange={(body) => set({ body })}
      />
    </>
  );
}

function SlideSheet({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [duration, setDuration] = useState(10);
  const [text, setText] = useState<TextContent>({ layout: 'hero', theme: 'blue', eyebrow: 'This week', headline: 'Fire drill on Thursday.', body: 'At 10 am. Please follow the wardens to the assembly point.' });
  const preview: Media = { id: 'preview', name, kind: 'text', duration, createdAt: 0, text };
  return (
    <Sheet
      title="New slide"
      wide
      onClose={onClose}
      footer={(close) => (
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="filled"
            disabled={!text.headline.trim()}
            onClick={() => {
              const m = addTextSlide(name.trim() || text.headline || 'Untitled slide', text, duration);
              toast(`Added “${m.name}” to the library`);
              close();
            }}
          >
            Add to library
          </Button>
        </>
      )}
    >
      <div className="editor-split">
        <Stage>
          <Slide media={preview} live />
        </Stage>
        <div className="form">
          <TextField label="Name" placeholder={text.headline} value={name} onChange={(e) => setName(e.target.value)} hint="Only you see this. Defaults to the headline." />
          <TextEditor value={text} onChange={setText} />
          <TextField label="Seconds on screen" type="number" inputMode="numeric" min={3} max={300} value={duration} onChange={(e) => setDuration(Number(e.target.value) || 10)} />
        </div>
      </div>
    </Sheet>
  );
}

function WebSheet({ onClose }: { onClose: () => void }) {
  const [url, setUrl] = useState('https://');
  const [name, setName] = useState('');
  const [duration, setDuration] = useState(15);
  const [touched, setTouched] = useState(false);
  const valid = /^https:\/\/[^\s]+\.[^\s]+/.test(url);
  return (
    <Sheet
      title="Add web page"
      onClose={onClose}
      footer={(close) => (
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="filled"
            disabled={!valid}
            onClick={() => {
              const m = addWebPage(name.trim() || new URL(url).host, url, duration);
              toast(`Added ${m.name} to the library`);
              close();
            }}
          >
            Add to library
          </Button>
        </>
      )}
    >
      <div className="form">
        <TextField
          label="Address"
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onBlur={() => setTouched(true)}
          aria-invalid={touched && !valid}
          hint={touched && !valid ? undefined : 'Must start with https://'}
        />
        {touched && !valid && <p className="error" role="alert">Enter a full address that starts with https://, for example https://example.com.</p>}
        <TextField label="Name" placeholder="Sales dashboard" value={name} onChange={(e) => setName(e.target.value)} />
        <TextField label="Seconds on screen" type="number" inputMode="numeric" min={5} max={600} value={duration} onChange={(e) => setDuration(Number(e.target.value) || 15)} />
        <p className="muted small">Some sites refuse to be shown inside other pages. If a page stays blank on the player, that site has blocked embedding.</p>
      </div>
    </Sheet>
  );
}

function EditMediaSheet({ media, onClose }: { media: Media; onClose: () => void }) {
  const state = useStore();
  const [confirm, setConfirm] = useState(false);
  const usedIn = state.playlists.filter((p) => p.items.some((i) => i.mediaId === media.id));
  return (
    <Sheet title={media.name} wide onClose={onClose} footer={(close) => <Button variant="filled" onClick={close}>Done</Button>}>
      {(close) => (
        <div className="editor-split">
          <div className="stack-sm">
            <Stage>
              <Slide media={media} live />
            </Stage>
            <p className="muted small">
              {KIND_LABEL[media.kind]}
              {media.size ? ` · ${(media.size / 1024 / 1024).toFixed(1)} MB` : ''} · Added {new Date(media.createdAt).toLocaleDateString()}
            </p>
            <p className="muted small">{usedIn.length ? `Used in ${usedIn.map((p) => p.name).join(', ')}.` : 'Not in any playlist yet.'}</p>
          </div>
          <div className="form">
            <TextField label="Name" value={media.name} onChange={(e) => updateMedia(media.id, { name: e.target.value })} />
            {media.kind === 'text' && media.text && <TextEditor value={media.text} onChange={(text) => updateMedia(media.id, { text })} />}
            {media.kind === 'web' && <TextField label="Address" value={media.url} onChange={(e) => updateMedia(media.id, { url: e.target.value })} />}
            <TextField
              label="Default seconds on screen"
              type="number"
              inputMode="numeric"
              min={3}
              max={600}
              value={media.duration}
              onChange={(e) => updateMedia(media.id, { duration: Number(e.target.value) || media.duration })}
              hint="Used when you add this to a playlist."
            />
            <p className="muted small">Changes save automatically and reach screens playing this item right away.</p>
            <div className="danger-zone">
              {confirm ? (
                <div className="row-gap wrap">
                  <span className="small">Delete it from the library{usedIn.length ? ` and ${usedIn.length} playlist${usedIn.length > 1 ? 's' : ''}` : ''}? This can't be undone.</span>
                  <Button
                    variant="destructive"
                    onClick={() => {
                      const name = media.name;
                      close();
                      setTimeout(() => deleteMedia(media.id), 180);
                      toast(`Deleted ${name}`);
                    }}
                  >
                    Delete
                  </Button>
                  <Button onClick={() => setConfirm(false)}>Cancel</Button>
                </div>
              ) : (
                <Button variant="destructive" onClick={() => setConfirm(true)}>Delete</Button>
              )}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}
