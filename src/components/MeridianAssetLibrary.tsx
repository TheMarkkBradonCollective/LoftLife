import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  Archive,
  Box,
  Check,
  Copy,
  Eye,
  FileUp,
  Folder,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  api,
  ApiError,
  type MeridianAsset,
  type MeridianAssetCategory,
  type MeridianAssetUsage,
  type MeridianAssetVersion,
} from '../net/api';

/**
 * The custom asset library inside the design studio.
 *
 * Uploads are read in the browser to make a real 3D thumbnail and to show the
 * model's size, then the server reads and validates the same GLB again before
 * it stores anything. The client never decides the stored dimensions.
 */
export interface MeridianAssetLibraryProps {
  assets: MeridianAsset[];
  categories: MeridianAssetCategory[];
  collections: string[];
  loading: boolean;
  canManage: boolean;
  onRefresh: () => Promise<void> | void;
  onPlace: (asset: MeridianAsset) => void;
}

type UploadFile = {
  file: File;
  format: 'glb' | 'gltf';
  dataBase64?: string;
  text?: string;
  previewBase64?: string;
  dimensions?: { w: number; h: number; d: number };
};

function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return btoa(binary);
}

function materialForPreview() {
  return new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.72, metalness: 0.05 });
}

/** Render the uploaded model to a PNG thumbnail. This is a real model render. */
async function makeThumbnail(
  file: UploadFile
): Promise<{ previewBase64?: string; dimensions?: { w: number; h: number; d: number } }> {
  const loader = new GLTFLoader();
  const parsed = file.format === 'glb'
    ? await loader.parseAsync(file.dataBase64 ? Uint8Array.from(atob(file.dataBase64), (char) => char.charCodeAt(0)).buffer : await file.file.arrayBuffer(), '')
    : await loader.parseAsync(file.text ?? '', '');
  const scene = parsed.scene;
  const bounds = new THREE.Box3().setFromObject(scene);
  if (bounds.isEmpty()) throw new Error('The model has no visible geometry.');
  const size = bounds.getSize(new THREE.Vector3());
  const centre = bounds.getCenter(new THREE.Vector3());

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(360, 260, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x0b1220, 0);
  const previewScene = new THREE.Scene();
  scene.position.sub(centre);
  previewScene.add(scene);
  previewScene.add(new THREE.AmbientLight(0xffffff, 1.4));
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(3, 5, 4);
  previewScene.add(key);
  const rim = new THREE.DirectionalLight(0x7dd3fc, 0.9);
  rim.position.set(-3, 2, -3);
  previewScene.add(rim);
  const radius = Math.max(0.4, size.length());
  const camera = new THREE.PerspectiveCamera(35, 360 / 260, 0.01, radius * 40);
  camera.position.set(radius * 1.1, radius * 0.85, radius * 1.2);
  camera.lookAt(0, 0, 0);
  renderer.render(previewScene, camera);
  const dataUrl = renderer.domElement.toDataURL('image/png');
  renderer.dispose();
  renderer.forceContextLoss();
  return {
    previewBase64: dataUrl.replace(/^data:image\/png;base64,/, ''),
    dimensions: { w: size.x, h: size.y, d: size.z },
  };
}

/** Show the stored thumbnail, or a neutral placeholder when it is missing. */
function AssetThumb({ asset, className }: { asset: MeridianAsset; className: string }) {
  const [failed, setFailed] = useState(false);
  if (!asset.previewUrl || failed) {
    return (
      <div className={`${className} flex items-center justify-center bg-slate-900 text-slate-600`}>
        <Box className="h-6 w-6" />
      </div>
    );
  }
  return <img src={asset.previewUrl} alt="" loading="lazy" onError={() => setFailed(true)} className={className} />;
}

function formatDate(value: number | null | undefined): string {
  if (!value) return 'Never';
  try {
    return new Date(value).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return 'Unknown';
  }
}

function sizeLabel(asset: MeridianAsset): string {
  return `${asset.dimensions.w.toFixed(2)} × ${asset.dimensions.d.toFixed(2)} × ${asset.dimensions.h.toFixed(2)} m`;
}

/** Drag-to-rotate model viewer for the library. */
function AssetModelViewer({ asset }: { asset: MeridianAsset }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x0b1220, 1);
    host.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0xffffff, 1.5));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(4, 6, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x67e8f9, 1);
    rim.position.set(-4, 2, -4);
    scene.add(rim);
    const root = new THREE.Group();
    scene.add(root);
    let yaw = 0.8;
    let pitch = 0.35;
    let distance = 4;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let frame = 0;
    const resize = () => {
      const width = host.clientWidth || 520;
      const height = host.clientHeight || 380;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };
    resize();
    window.addEventListener('resize', resize);
    const down = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      host.setPointerCapture(event.pointerId);
    };
    const move = (event: PointerEvent) => {
      if (!dragging) return;
      yaw -= (event.clientX - lastX) * 0.008;
      pitch = Math.max(-0.2, Math.min(1.2, pitch + (event.clientY - lastY) * 0.006));
      lastX = event.clientX;
      lastY = event.clientY;
    };
    const up = () => {
      dragging = false;
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      distance = Math.max(1, Math.min(30, distance * (1 + event.deltaY * 0.001)));
    };
    host.addEventListener('pointerdown', down);
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerup', up);
    host.addEventListener('pointercancel', up);
    host.addEventListener('wheel', wheel, { passive: false });
    const loader = new GLTFLoader();
    let loadedRoot: THREE.Object3D | null = null;
    const animate = () => {
      frame = requestAnimationFrame(animate);
      const target = new THREE.Vector3(0, distance * 0.08, 0);
      camera.position.set(
        target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
        target.y + Math.sin(pitch) * distance,
        target.z + Math.cos(yaw) * Math.cos(pitch) * distance
      );
      camera.lookAt(target);
      renderer.render(scene, camera);
    };
    animate();
    loader.load(
      asset.modelUrl,
      (gltf) => {
        if (disposed) return;
        const bounds = new THREE.Box3().setFromObject(gltf.scene);
        const size = bounds.getSize(new THREE.Vector3());
        const centre = bounds.getCenter(new THREE.Vector3());
        distance = Math.max(1.4, size.length() * 1.5);
        camera.near = Math.max(0.01, distance / 200);
        camera.far = distance * 20;
        camera.updateProjectionMatrix();
        gltf.scene.position.sub(centre);
        loadedRoot = gltf.scene;
        root.add(gltf.scene);
        setStatus('ready');
      },
      undefined,
      () => {
        if (!disposed) setStatus('error');
      }
    );
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      host.removeEventListener('pointerdown', down);
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', up);
      host.removeEventListener('pointercancel', up);
      host.removeEventListener('wheel', wheel);
      window.removeEventListener('resize', resize);
      if (loadedRoot) root.remove(loadedRoot);
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement);
    };
  }, [asset.modelUrl]);

  return (
    <div className="relative h-[300px] overflow-hidden rounded-xl border border-white/10 bg-slate-950">
      <div ref={hostRef} className="h-full w-full cursor-grab active:cursor-grabbing" />
      {status !== 'ready' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-300">
          {status === 'loading' ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Preview could not load. The thumbnail is still available.'}
        </div>
      )}
      {status === 'ready' && (
        <span className="pointer-events-none absolute bottom-2 left-3 text-[10px] text-slate-400">Drag to rotate · scroll to zoom</span>
      )}
    </div>
  );
}

export function MeridianAssetLibrary({
  assets,
  categories,
  collections,
  loading,
  canManage,
  onRefresh,
  onPlace,
}: MeridianAssetLibraryProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [collection, setCollection] = useState('');
  const [archived, setArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [manageId, setManageId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const visible = assets.filter((asset) => {
    if (!archived && asset.status !== 'available') return false;
    if (archived && asset.status !== 'archived') return false;
    if (category && asset.category !== category) return false;
    if (collection && asset.collection !== collection) return false;
    if (query.trim()) {
      const needle = query.trim().toLowerCase();
      if (!`${asset.name} ${asset.category} ${asset.collection} ${asset.tags.join(' ')}`.toLowerCase().includes(needle)) return false;
    }
    return true;
  });

  const preview = assets.find((asset) => asset.id === previewId) ?? null;
  const managed = assets.find((asset) => asset.id === manageId) ?? null;

  const act = useCallback(
    async (work: () => Promise<unknown>, success: string) => {
      setBusy(true);
      setError(null);
      setNote(null);
      try {
        await work();
        setNote(success);
        await onRefresh();
      } catch (requestError: unknown) {
        setError(requestError instanceof ApiError ? requestError.message : requestError instanceof Error ? requestError.message : 'That action failed.');
      } finally {
        setBusy(false);
      }
    },
    [onRefresh]
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between gap-2 pb-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300/70">Asset library</p>
          <p className="text-sm font-semibold text-slate-100">{assets.length} original assets</p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10"
            title="Refresh library"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {canManage && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="flex items-center gap-1.5 rounded-lg bg-cyan-400 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-cyan-300"
            >
              <UploadCloud className="h-3.5 w-3.5" /> Import asset
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2 pb-3">
        <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/60 px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-slate-500" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, tag, collection"
            className="min-w-0 flex-1 bg-transparent text-xs text-slate-100 outline-none placeholder:text-slate-500"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-lg border border-white/10 bg-slate-950/60 px-2 py-1.5 text-[11px] text-slate-200 outline-none"
          >
            <option value="">All categories</option>
            {categories.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.name}</option>
            ))}
          </select>
          <select
            value={collection}
            onChange={(event) => setCollection(event.target.value)}
            className="rounded-lg border border-white/10 bg-slate-950/60 px-2 py-1.5 text-[11px] text-slate-200 outline-none"
          >
            <option value="">All collections</option>
            {collections.map((entry) => (
              <option key={entry} value={entry}>{entry}</option>
            ))}
          </select>
        </div>
        <label className="flex items-center gap-2 text-[11px] text-slate-400">
          <input type="checkbox" checked={archived} onChange={(event) => setArchived(event.target.checked)} className="accent-cyan-400" />
          Show archived assets
        </label>
      </div>

      {(error || note) && (
        <div className={`mb-2 rounded-lg border px-2.5 py-1.5 text-[11px] ${error ? 'border-rose-400/30 bg-rose-400/10 text-rose-100' : 'border-cyan-400/30 bg-cyan-400/10 text-cyan-100'}`}>
          {error ?? note}
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {loading && visible.length === 0 && (
          <div className="flex items-center justify-center py-10 text-slate-400"><Loader2 className="h-5 w-5 animate-spin" /></div>
        )}
        {!loading && visible.length === 0 && (
          <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center text-xs text-slate-400">
            {archived ? 'No archived assets.' : 'No assets match. Import a GLB or embedded glTF to start the library.'}
          </div>
        )}
        {visible.map((asset) => (
          <div key={asset.id} className="rounded-xl border border-white/10 bg-slate-950/50 p-2">
            <button type="button" onClick={() => setPreviewId(asset.id)} className="flex w-full gap-2 text-left">
              <AssetThumb
                asset={asset}
                className="h-16 w-20 flex-none rounded-lg border border-white/10 bg-slate-900 object-cover"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-100">{asset.name}</p>
                <p className="mt-0.5 truncate text-[10px] text-slate-400">{asset.category.replace(/_/g, ' ')} · v{asset.version}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">{sizeLabel(asset)}</p>
                <p className="mt-1 flex items-center gap-2 text-[10px] text-slate-500">
                  <span className={asset.status === 'available' ? 'text-emerald-300' : 'text-amber-300'}>{asset.status}</span>
                  <span>{asset.usedByCurrent} rooms</span>
                </p>
              </div>
            </button>
            <div className="mt-2 flex gap-1.5">
              <button
                type="button"
                onClick={() => onPlace(asset)}
                disabled={asset.status !== 'available'}
                className="flex-1 rounded-lg bg-cyan-400/90 px-2 py-1 text-[10px] font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Place in room
              </button>
              <button
                type="button"
                onClick={() => setPreviewId(asset.id)}
                className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/10"
                title="Preview in 3D"
              >
                <Eye className="h-3 w-3" />
              </button>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setManageId(asset.id)}
                  className="rounded-lg border border-white/10 px-2 py-1 text-[10px] text-slate-300 hover:bg-white/10"
                  title="Manage asset"
                >
                  <Tag className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {preview && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-2xl border border-white/10 bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300/70">3D asset preview</p>
                <h3 className="text-lg font-semibold text-slate-100">{preview.name}</h3>
                <p className="text-[11px] text-slate-400">
                  {preview.category.replace(/_/g, ' ')} · v{preview.version} of {preview.currentVersion} · {sizeLabel(preview)}
                </p>
              </div>
              <button type="button" onClick={() => setPreviewId(null)} className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10">
                <X className="h-4 w-4" />
              </button>
            </div>
            <AssetModelViewer asset={preview} />
            <div className="mt-3 flex items-center justify-between gap-2">
              <p className="text-[10px] text-slate-500">Asset ID {preview.id} · {Math.round(preview.bytes / 1024)} KB · {preview.stats.triangles ?? 0} triangles</p>
              <button
                type="button"
                onClick={() => { setPreviewId(null); onPlace(preview); }}
                disabled={preview.status !== 'available'}
                className="rounded-lg bg-cyan-400 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-40"
              >
                Place in room
              </button>
            </div>
          </div>
        </div>
      )}

      {managed && (
        <ManageAssetDialog
          asset={managed}
          categories={categories}
          busy={busy}
          onClose={() => setManageId(null)}
          onChanged={onRefresh}
          onError={setError}
          onNote={setNote}
          act={act}
        />
      )}

      {uploadOpen && (
        <ImportAssetDialog
          categories={categories}
          onClose={() => setUploadOpen(false)}
          onRefresh={onRefresh}
          onNote={setNote}
          onError={setError}
        />
      )}
    </div>
  );
}

/* ------------------------------ import dialog ------------------------------ */

function ImportAssetDialog({
  categories,
  onClose,
  onRefresh,
  onNote,
  onError,
}: {
  categories: MeridianAssetCategory[];
  onClose: () => void;
  onRefresh: () => Promise<void> | void;
  onNote: (value: string | null) => void;
  onError: (value: string | null) => void;
}) {
  const [file, setFile] = useState<UploadFile | null>(null);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(categories[0]?.id ?? 'furniture');
  const [tags, setTags] = useState('');
  const [collection, setCollection] = useState('');
  const [description, setDescription] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [localCategories, setLocalCategories] = useState(categories);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => setLocalCategories(categories), [categories]);

  const readFile = async (input: File) => {
    setReading(true);
    setLocalError(null);
    onError(null);
    try {
      const lower = input.name.toLowerCase();
      const format = lower.endsWith('.glb') ? 'glb' : lower.endsWith('.gltf') ? 'gltf' : null;
      if (!format) throw new Error('Use a .glb or an embedded .gltf file.');
      if (input.size > 12 * 1024 * 1024) throw new Error('The file is larger than 12 MB.');
      const staged: UploadFile = { file: input, format };
      if (format === 'glb') {
        staged.dataBase64 = bytesToBase64(await input.arrayBuffer());
      } else {
        staged.text = await input.text();
      }
      const thumb: { previewBase64?: string; dimensions?: { w: number; h: number; d: number } } = await makeThumbnail(staged).catch(() => ({}));
      setFile({ ...staged, ...thumb });
      setName((current) => current || input.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    } catch (error) {
      setFile(null);
      setLocalError(error instanceof Error ? error.message : 'The model could not be read.');
    } finally {
      setReading(false);
    }
  };

  const addCategory = async () => {
    if (!newCategory.trim()) return;
    setSaving(true);
    try {
      const result = await api.createMeridianAssetCategory(newCategory.trim());
      setLocalCategories((current) => [...current, result.category]);
      setCategory(result.category.id);
      setNewCategory('');
    } catch (error) {
      setLocalError(error instanceof ApiError ? error.message : 'The category could not be created.');
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    if (!file) return;
    setSaving(true);
    setLocalError(null);
    try {
      const result = await api.importMeridianAsset({
        fileName: file.file.name,
        dataBase64: file.dataBase64,
        text: file.text,
        previewBase64: file.previewBase64,
        meta: { name: name.trim() || file.file.name, category, tags: tags.split(','), collection: collection.trim(), description: description.trim() },
      });
      onNote(
        result.duplicate
          ? `That file is already in the library as ${result.asset.name} (v${result.version}).`
          : `Imported ${result.asset.name} v${result.version} · ${result.asset.dimensions.w.toFixed(2)} × ${result.asset.dimensions.d.toFixed(2)} m`
      );
      await onRefresh();
      onClose();
    } catch (error) {
      setLocalError(error instanceof ApiError ? error.message : 'The asset could not be imported.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300/70">Import original asset</p>
            <h3 className="text-lg font-semibold text-slate-100">GLB or embedded glTF</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10"><X className="h-4 w-4" /></button>
        </div>
        <p className="mb-3 text-[11px] text-slate-400">
          The server validates the model, reads its real size, removes editor-only data for the runtime copy and keeps the original file.
        </p>
        <label className="mb-3 flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-cyan-300/30 bg-cyan-400/5 px-4 py-5 text-center hover:bg-cyan-400/10">
          <FileUp className="h-6 w-6 text-cyan-300" />
          <span className="text-xs font-semibold text-slate-100">{reading ? 'Reading model…' : file ? file.file.name : 'Choose a .glb or .gltf file'}</span>
          <span className="text-[10px] text-slate-400">Up to 12 MB · one file with embedded textures</span>
          <input
            type="file"
            accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
            className="hidden"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              if (picked) void readFile(picked);
            }}
          />
        </label>
        {file?.previewBase64 && (
          <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-2">
            <img src={`data:image/png;base64,${file.previewBase64}`} alt="Generated thumbnail" className="h-16 w-20 rounded-lg border border-white/10 object-cover" />
            <p className="text-[11px] text-slate-300">
              Thumbnail generated from the model.
              {file.dimensions && <><br />{file.dimensions.w.toFixed(2)} × {file.dimensions.d.toFixed(2)} × {file.dimensions.h.toFixed(2)} m</>}
            </p>
          </div>
        )}
        {file && !file.previewBase64 && (
          <p className="mb-3 rounded-xl border border-amber-300/30 bg-amber-400/10 p-2 text-[11px] text-amber-100">
            No thumbnail could be generated. You can still import the model; the library will show a placeholder.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-400">
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
          <label className="text-[10px] uppercase tracking-wider text-slate-400">
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none">
              {localCategories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label className="text-[10px] uppercase tracking-wider text-slate-400">
            Collection
            <input value={collection} onChange={(event) => setCollection(event.target.value)} placeholder="e.g. Lobby 2026" className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
          <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-400">
            Tags (comma separated)
            <input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="walnut, lounge, warm" className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
          <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-400">
            Description
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} className="mt-1 w-full resize-none rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
        </div>
        <div className="mt-2 flex gap-2">
          <input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="New category name" className="min-w-0 flex-1 rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-100 outline-none" />
          <button type="button" disabled={saving || !newCategory.trim()} onClick={() => void addCategory()} className="flex items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40">
            <Plus className="h-3 w-3" /> Add
          </button>
        </div>
        {localError && <p className="mt-2 rounded-lg border border-rose-400/30 bg-rose-400/10 px-2.5 py-1.5 text-[11px] text-rose-100">{localError}</p>}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/10">Cancel</button>
          <button type="button" disabled={!file || saving || reading} onClick={() => void submit()} className="flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-40">
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} Validate and import
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------ manage dialog ------------------------------ */

function ManageAssetDialog({
  asset,
  categories,
  busy,
  onClose,
  onChanged,
  onError,
  onNote,
  act,
}: {
  asset: MeridianAsset;
  categories: MeridianAssetCategory[];
  busy: boolean;
  onClose: () => void;
  onChanged: () => Promise<void> | void;
  onError: (value: string | null) => void;
  onNote: (value: string | null) => void;
  act: (work: () => Promise<unknown>, success: string) => Promise<void>;
}) {
  const [name, setName] = useState(asset.name);
  const [category, setCategory] = useState(asset.category);
  const [tags, setTags] = useState(asset.tags.join(', '));
  const [collection, setCollection] = useState(asset.collection);
  const [description, setDescription] = useState(asset.description);
  const [status, setStatus] = useState(asset.status);
  const [usage, setUsage] = useState<MeridianAssetUsage | null>(null);
  // The library list leaves versions out to stay small; the detail read fills
  // the version history in so staff can see every stored version here.
  const [versions, setVersions] = useState<MeridianAssetVersion[]>(asset.versions ?? []);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api.meridianAssetUsage(asset.id).then((result) => {
      if (!cancelled) setUsage(result);
    }).catch(() => {});
    void api.meridianAsset(asset.id).then((result) => {
      if (!cancelled) setVersions(result.asset.versions ?? []);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [asset.id]);

  const save = () =>
    act(
      () =>
        api.updateMeridianAsset(asset.id, {
          name,
          category,
          tags: tags.split(','),
          collection,
          description,
          status,
        }),
      'Asset details saved.'
    );

  const uploadVersion = async (file: File) => {
    setUploading(true);
    onError(null);
    try {
      const lower = file.name.toLowerCase();
      const format = lower.endsWith('.glb') ? 'glb' : lower.endsWith('.gltf') ? 'gltf' : null;
      if (!format) throw new Error('Use a .glb or embedded .gltf file.');
      const staged: UploadFile = { file, format };
      if (format === 'glb') staged.dataBase64 = bytesToBase64(await file.arrayBuffer());
      else staged.text = await file.text();
      const thumb: { previewBase64?: string; dimensions?: { w: number; h: number; d: number } } = await makeThumbnail(staged).catch(() => ({}));
      const result = await api.importMeridianAsset({
        fileName: file.name,
        dataBase64: staged.dataBase64,
        text: staged.text,
        previewBase64: thumb.previewBase64,
        assetId: asset.id,
        meta: { name, category, tags: tags.split(','), collection, description },
      });
      onNote(result.duplicate ? `That file is already version ${result.version}.` : `Version ${result.version} stored. Published rooms still use their pinned version.`);
      await onChanged();
      onClose();
    } catch (error) {
      onError(error instanceof ApiError ? error.message : error instanceof Error ? error.message : 'The version could not be uploaded.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/80 p-4" role="dialog" aria-modal="true">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-slate-900 p-4 shadow-2xl">
        <div className="mb-3 flex items-start justify-between">
          <div>
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-300/70">Manage asset</p>
            <h3 className="text-lg font-semibold text-slate-100">{asset.name}</h3>
            <p className="text-[11px] text-slate-400">{asset.id} · v{asset.version} of {asset.currentVersion} · {sizeLabel(asset)}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/10"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-400">
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
          <label className="text-[10px] uppercase tracking-wider text-slate-400">
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none">
              {categories.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
          </label>
          <label className="text-[10px] uppercase tracking-wider text-slate-400">
            Status
            <select value={status} onChange={(event) => setStatus(event.target.value as 'available' | 'archived')} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none">
              <option value="available">Available</option>
              <option value="archived">Archived</option>
            </select>
          </label>
          <label className="text-[10px] uppercase tracking-wider text-slate-400">
            Collection
            <input value={collection} onChange={(event) => setCollection(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
          <label className="text-[10px] uppercase tracking-wider text-slate-400">
            Tags
            <input value={tags} onChange={(event) => setTags(event.target.value)} className="mt-1 w-full rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
          <label className="col-span-2 text-[10px] uppercase tracking-wider text-slate-400">
            Description
            <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} className="mt-1 w-full resize-none rounded-lg border border-white/10 bg-slate-950/70 px-2.5 py-1.5 text-xs normal-case tracking-normal text-slate-100 outline-none" />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => void save()} className="flex items-center gap-1 rounded-lg bg-cyan-400 px-3 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-40">
            <Check className="h-3.5 w-3.5" /> Save details
          </button>
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileUp className="h-3.5 w-3.5" />} Upload new version
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".glb,.gltf"
            className="hidden"
            onChange={(event) => {
              const picked = event.target.files?.[0];
              if (picked) void uploadVersion(picked);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(() => api.duplicateMeridianAsset(asset.id), 'Asset duplicated as a new asset.').then(onClose)}
            className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40"
          >
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('Delete this asset permanently? A referenced asset cannot be deleted.')) return;
              void act(async () => {
                await api.deleteMeridianAsset(asset.id);
                onClose();
              }, 'Asset deleted.');
            }}
            className="flex items-center gap-1 rounded-lg border border-rose-400/30 px-3 py-1.5 text-[11px] text-rose-200 hover:bg-rose-400/10 disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/10 bg-slate-950/50 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400"><Box className="h-3 w-3" /> Versions</p>
          <div className="space-y-1">
            {versions.map((version) => (
              <div key={version.version} className="flex items-center justify-between text-[11px] text-slate-300">
                <span>v{version.version} · {version.dimensions.w.toFixed(2)} × {version.dimensions.d.toFixed(2)} m</span>
                <span className="text-slate-500">{formatDate(version.createdAt)}{version.version === asset.currentVersion ? ' · current for new placements' : ''}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-slate-500">A new version never changes a published room. Rooms keep the version they pinned until someone republishes with the newer one.</p>
        </div>

        <div className="mt-3 rounded-xl border border-white/10 bg-slate-950/50 p-3">
          <p className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-400"><Folder className="h-3 w-3" /> Used by</p>
          {usage === null ? (
            <p className="text-[11px] text-slate-500">Reading room references…</p>
          ) : usage.usedByCurrent === 0 ? (
            <p className="text-[11px] text-slate-400">No published room uses this asset yet.</p>
          ) : (
            <div className="max-h-24 space-y-1 overflow-y-auto text-[11px] text-slate-300">
              {usage.currentRooms.map((room) => (
                <div key={`${room.shellId}-${room.revision}`} className="flex justify-between gap-2">
                  <span className="truncate">{room.shellId.replace(/^meridian\./, '')}</span>
                  <span className="text-slate-500">rev {room.revision} · v{room.version}</span>
                </div>
              ))}
            </div>
          )}
          {(asset.status === 'archived' || usage?.totalReferences) && (
            <p className="mt-2 flex items-center gap-1 text-[10px] text-amber-200"><Archive className="h-3 w-3" /> Archive keeps every reference safe. Delete is blocked while a room or revision uses it.</p>
          )}
        </div>
      </div>
    </div>
  );
}
