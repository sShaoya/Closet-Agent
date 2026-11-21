"use client";

// A day's outfit collages in a modal (native <dialog>: Esc, focus trap and the dimmed backdrop come with it).
// It opens when rendered (the page renders it for ?day=…); closing it — ×, Esc or a tap outside — returns to the
// month's URL.
import { X } from "lucide-react";
import { useRouter } from "next/navigation";

// Ref callback: show as a modal once the element is in the page. Braces matter: a ref callback may only return a cleanup.
const openAsModal = (el: HTMLDialogElement | null) => {
  if (el && !el.open) el.showModal();
};

export default function CollageModal({
  title,
  images,
  closeHref,
}: {
  title: string;
  images: { src: string; alt: string }[];
  closeHref: string;
}) {
  const router = useRouter();
  const handleClose = () => router.replace(closeHref, { scroll: false });
  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === e.currentTarget) e.currentTarget.close(); // the click landed outside the panel
  };

  return (
    <dialog
      ref={openAsModal}
      onClose={handleClose}
      onClick={handleBackdropClick}
      aria-label={`Outfits on ${title}`}
      className="m-auto max-h-[90vh] w-[min(32rem,calc(100%-1.5rem))] rounded-2xl bg-white p-0 backdrop:bg-black/60"
    >
      <div className="flex items-center border-b border-neutral-200 px-4 py-3">
        <p className="font-semibold">{title}</p>
        <form method="dialog" className="ml-auto">
          <button aria-label="Close" className="rounded-full p-1 text-neutral-500 hover:bg-neutral-100">
            <X size={20} />
          </button>
        </form>
      </div>
      <div className="space-y-4 p-3">
        {images.map((img, i) => (
          <figure key={img.src}>
            {images.length > 1 && (
              <figcaption className="mb-1 text-xs font-medium text-neutral-500 uppercase">
                Outfit {i + 1} of {images.length}
              </figcaption>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element -- generated collage */}
            <img src={img.src} alt={img.alt} className="w-full rounded-xl" />
          </figure>
        ))}
      </div>
    </dialog>
  );
}
