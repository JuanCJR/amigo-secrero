import { useEffect, useRef, useState } from 'react';
import type { WishItem } from '../lib/api';
import { Icon } from './Icon';

const hue = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};

/** Link legible: sin https:// ni www., para mostrarlo en la tarjeta. */
const prettyUrl = (u: string) => u.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');

/** Copia al portapapeles; si el navegador no deja (http, webviews viejos), usa el método antiguo. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function WishCard({ item, onDelete, flipId, readOnly }: { item: Pick<WishItem, 'url' | 'note' | 'title' | 'image' | 'site'> & { id?: string }; onDelete?: (el: HTMLElement) => void; flipId?: string; readOnly?: boolean }) {
  const [imgOk, setImgOk] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  // la vista previa (sin borrar ni solo lectura) no lleva acciones
  const actions = readOnly || !!onDelete;
  const linkProps = { href: item.url, target: '_blank', rel: 'noopener noreferrer' };

  const copy = async () => {
    const ok = await copyText(item.url);
    setCopied(ok ? 'ok' : 'fail');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(null), 2200);
  };

  return (
    <div className={`wish ${actions ? 'has-actions' : ''}`} data-flip-id={flipId}>
      <a className="wish-thumb" style={{ background: `hsl(${hue(item.site)} 60% 82%)` }} {...linkProps} tabIndex={-1} aria-hidden="true">
        {item.image && imgOk ? (
          <img src={item.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImgOk(false)} />
        ) : (
          <span className="wish-mono">{item.site.slice(0, 1).toUpperCase()}</span>
        )}
      </a>
      <span className="wish-body">
        <a className="wish-title" {...linkProps}>
          {item.title || 'Opción de regalo'}
        </a>
        <small className="wish-site">{item.site}</small>
        {item.note && <span className="wish-note">“{item.note}”</span>}
        {actions && (
          <a className="wish-url" {...linkProps}>
            {prettyUrl(item.url)}
          </a>
        )}
      </span>
      {!readOnly && onDelete && (
        <button
          className={`wish-del ${confirm ? 'is-confirm' : ''}`}
          aria-label={confirm ? 'Toca de nuevo para borrar' : `Borrar ${item.title || 'este deseo'}`}
          onClick={(e) => {
            e.preventDefault();
            if (!confirm) {
              setConfirm(true);
              window.setTimeout(() => setConfirm(false), 2500);
              return;
            }
            onDelete(e.currentTarget.closest('.wish') as HTMLElement);
          }}
        >
          {confirm ? '¿Borrar?' : <Icon name="trash" />}
        </button>
      )}
      {actions && (
        <span className="wish-actions">
          <a className="wish-act is-open" {...linkProps}>
            <Icon name="external" size={18} /> Abrir link
          </a>
          <button type="button" className={`wish-act ${copied === 'ok' ? 'is-copied' : ''}`} onClick={copy} aria-live="polite">
            <Icon name={copied === 'ok' ? 'check' : 'copy'} size={18} />
            {copied === 'ok' ? '¡Copiado!' : copied === 'fail' ? 'Mantén apretao el link' : 'Copiar link'}
          </button>
        </span>
      )}
    </div>
  );
}
