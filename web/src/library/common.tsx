import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import {
  X,
  ChevronDown,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronFirst,
  ChevronLast,
  Clock3,
  SquareDashed,
} from "lucide-react";
import { useUI } from "./strings";
import { daysUntil, state, type Item, type Library } from "./model";
export const iconProps = { size: 17, strokeWidth: 1.8 };
export function IconButton({
  title,
  children,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={"icon-btn " + className}
      {...props}
    >
      {children}
    </button>
  );
}
export function Popup({
  children,
  hide,
  anchor,
}: {
  children: ReactNode;
  hide: () => void;
  anchor: HTMLElement;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(hide);
  close.current = hide;
  useLayoutEffect(() => {
    const el = ref.current!;
    function locate() {
      const box = anchor.getBoundingClientRect();
      el.style.left =
        Math.max(
          10,
          Math.min(
            window.innerWidth - el.offsetWidth - 10,
            box.right - el.offsetWidth,
          ),
        ) + "px";
      el.style.top =
        Math.max(
          9,
          Math.min(
            window.innerHeight - el.offsetHeight - 9,
            box.bottom + el.offsetHeight + 9 > innerHeight &&
              box.top > el.offsetHeight + 7
              ? box.top - 5 - el.offsetHeight
              : box.bottom + 5,
          ),
        ) + "px";
    }
    locate();
    const onPress = (e: PointerEvent) => {
      if (!el.contains(e.target as Node) && !anchor.contains(e.target as Node))
        close.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close.current();
        anchor.focus({ preventScroll: true });
      }
      if (["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) {
        const buttons = Array.from(
          el.querySelectorAll<HTMLButtonElement>("button:not([disabled])"),
        );
        if (!buttons.length) return;
        e.preventDefault();
        const pos = buttons.indexOf(
          document.activeElement as HTMLButtonElement,
        );
        const next =
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? buttons.length - 1
              : (pos + (e.key === "ArrowUp" ? -1 : 1) + buttons.length) %
                buttons.length;
        buttons[next].focus();
      }
    };
    document.addEventListener("pointerdown", onPress, true);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", locate);
    window.addEventListener("scroll", locate, true);
    el.querySelector<HTMLButtonElement>("button:not([disabled])")?.focus({
      preventScroll: true,
    });
    return () => {
      document.removeEventListener("pointerdown", onPress, true);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", locate);
      window.removeEventListener("scroll", locate, true);
    };
  }, [anchor]);
  return createPortal(
    <div
      className="pop"
      ref={ref}
      onBlur={(e) => {
        if (
          e.relatedTarget &&
          !e.currentTarget.contains(e.relatedTarget as Node) &&
          e.relatedTarget !== anchor
        )
          hide();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if ((e.target as Element).closest("button")) hide();
      }}
    >
      {children}
    </div>,
    document.querySelector(".qrf-library") ?? document.body,
  );
}
export function Modal({
  title,
  close,
  children,
  footer,
  kind = "",
  blocked = false,
  sub,
}: {
  title: ReactNode;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
  kind?: string;
  blocked?: boolean;
  sub?: ReactNode;
}) {
  const { t } = useUI(),
    ref = useRef<HTMLDialogElement>(null);
  const down = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current!;
    const prev = document.activeElement as HTMLElement;
    el.showModal();
    (
      el.querySelector<HTMLElement>("[data-focus]") ??
      el.querySelector<HTMLElement>("h2")
    )?.focus({ preventScroll: true });
    return () => {
      el.close();
      if (prev?.isConnected) prev.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      aria-labelledby="modal-title"
      ref={ref}
      className={"modal " + kind}
      onCancel={(e) => {
        e.preventDefault();
        if (!blocked) close();
      }}
      onPointerDown={(e) => (down.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (down.current && e.target === e.currentTarget && !blocked) close();
      }}
    >
      <div className="modal-in">
        <header>
          <div>
            <h2 tabIndex={-1} id="modal-title">
              {title}
            </h2>
            {sub}
          </div>
          <IconButton disabled={blocked} title={t("close")} onClick={close}>
            <X />
          </IconButton>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>
  );
}
export function Status({
  item: q,
  full = false,
}: {
  item: Item;
  full?: boolean;
}) {
  const { t } = useUI(),
    status = state(q);
  const diff = daysUntil(q.expires);
  const text =
    status === "soon" && full
      ? diff === 0
        ? t("expiresToday")
        : diff === 1
          ? t("expiresOne")
          : t("expiresIn").replace("{n}", String(diff))
      : t(status);
  return (
    <span
      className={"status " + status}
      title={status === "soon" ? t("soonHint") : undefined}
    >
      {status === "static" ? (
        <SquareDashed />
      ) : status === "soon" ? (
        <Clock3 />
      ) : (
        <i />
      )}
      {text}
    </span>
  );
}
export function Box({
  some = false,
  all,
  label,
  onChange,
}: {
  some?: boolean;
  all: boolean;
  label: string;
  onChange: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    ref.current!.indeterminate = some && !all;
  }, [some, all]);
  return (
    <label className="box" title={label}>
      <input
        ref={ref}
        aria-label={label}
        type="checkbox"
        checked={all}
        onChange={onChange}
      />
      <span aria-hidden="true">{some && !all ? <b /> : <Check />}</span>
    </label>
  );
}
export function Select({
  title,
  value,
  on,
  entries,
  blank,
  required,
}: {
  title: string;
  value: string;
  on: (v: string) => void;
  entries: [string, string][];
  blank?: string;
  required?: boolean;
}) {
  return (
    <label className="field">
      <span>{title}</span>
      <div className="sel">
        <select
          value={value}
          onChange={(e) => on(e.target.value)}
          required={required}
        >
          {blank !== undefined && <option value="">{blank}</option>}
          {entries.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <ChevronDown />
      </div>
    </label>
  );
}
export function folderChoices(lib: Library): [string, string][] {
  return lib.folders.map((f) => [f.id, f.label]);
}
export function campaigns(lib: Library) {
  return Array.from(new Set(lib.items.map((q) => q.campaign).filter(Boolean)));
}
export function tags(lib: Library) {
  return Array.from(new Set(lib.items.flatMap((q) => q.tags))).sort();
}
export function CampaignField({
  value,
  set,
  lib,
  pending = false,
  setCustom,
}: {
  value: string;
  set: (s: string) => void;
  lib: Library;
  pending?: boolean;
  setCustom?: (v: boolean) => void;
}) {
  const { t } = useUI();
  const list = campaigns(lib),
    [custom, input] = useState(!!value && !list.includes(value));
  return (
    <>
      <Select
        title={t("campaign")}
        value={pending ? "" : custom ? "!" : value ? "c:" + value : "~"}
        on={(v) => {
          input(v === "!");
          setCustom?.(v === "!");
          set(v.startsWith("c:") ? v.slice(2) : "");
        }}
        entries={[
          ["~", t("noCampaign")],
          ...list.map((c): [string, string] => ["c:" + c, c]),
          ["!", "+ " + t("newCampaign")],
        ]}
        blank={pending ? t("chooseCampaign") : undefined}
        required
      />
      {custom && (
        <label className="field">
          <span>{t("newCampaign")}</span>
          <input
            autoComplete="off"
            placeholder={t("otherCampaign")}
            maxLength={200}
            required
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
    </>
  );
}
export function Pager({
  page,
  total,
  set,
  size,
  limit,
}: {
  page: number;
  total: number;
  set: (n: number) => void;
  size: number;
  limit?: (n: number) => void;
}) {
  const { num, t } = useUI();
  const pages = Math.max(1, Math.ceil(total / size));
  const nums = Array.from(
    { length: Math.min(pages, 5) },
    (_, i) => Math.max(1, Math.min(page - 2, pages - 4)) + i,
  );
  if (pages === 1 && !limit) return null;
  return (
    <div className="pager">
      <span>
        {num((page - 1) * size + 1)}–{num(Math.min(total, page * size))}{" "}
        {t("of")} {num(total)}
      </span>
      <div className="pages">
        <IconButton
          title={t("prevPage")}
          disabled={page <= 1}
          onClick={() => set(page - 1)}
        >
          <ChevronLeft />
        </IconButton>
        {nums[0] > 1 && (
          <IconButton title={t("page") + " 1"} onClick={() => set(1)}>
            <ChevronFirst />
          </IconButton>
        )}
        {nums.map((n) => (
          <button
            type="button"
            key={n}
            aria-label={t("page") + " " + n}
            className="icon-btn"
            aria-current={page === n ? "page" : undefined}
            onClick={() => set(n)}
          >
            {n}
          </button>
        ))}
        {nums[nums.length - 1] < pages && (
          <IconButton
            title={t("page") + " " + pages}
            onClick={() => set(pages)}
          >
            <ChevronLast />
          </IconButton>
        )}
        <IconButton
          title={t("nextPage")}
          disabled={page >= pages}
          onClick={() => set(page + 1)}
        >
          <ChevronRight />
        </IconButton>
      </div>
      {limit && (
        <label>
          {t("perPage")}{" "}
          <select value={size} onChange={(e) => limit(Number(e.target.value))}>
            {[12, 24, 48].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
export type Menu = (a: HTMLElement, body: ReactNode) => void;
