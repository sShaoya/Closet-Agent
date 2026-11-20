// One wardrobe item as a tile: square photo + name, with optional extra lines below (`children`).
// Used by the wardrobe page (server) and the item picker (browser), so it has no hooks or server-only code.

export default function ItemTile({
  photoUrl,
  photoUrl2x,
  name,
  title,
  className = "",
  children,
}: {
  photoUrl: string;
  photoUrl2x?: string; // sharper photo for high-resolution screens
  name: string;
  title?: string; // shown on hover (e.g. Claude's description)
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <figure className={`overflow-hidden rounded-xl border border-neutral-200 bg-white ${className}`} title={title}>
      {/* eslint-disable-next-line @next/next/no-img-element -- /api/photos already resizes and caches */}
      <img
        src={photoUrl}
        srcSet={photoUrl2x ? `${photoUrl} 1x, ${photoUrl2x} 2x` : undefined}
        alt={name}
        loading="lazy"
        className="aspect-square w-full bg-white object-contain p-1"
      />
      <figcaption className="px-2 pb-2">
        <p className="line-clamp-2 text-xs leading-snug font-medium">{name}</p>
        {children}
      </figcaption>
    </figure>
  );
}
