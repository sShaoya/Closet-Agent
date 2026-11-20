// Your outfit photo in the chat (a small data-URL thumbnail), with the note you typed under it, if any.
export default function PhotoMessage({ image, caption }: { image: string; caption: string }) {
  return (
    <div className="flex justify-end">
      <div className="flex max-w-[60%] flex-col items-end gap-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
        <img src={image} alt="Your outfit photo" className="max-h-72 rounded-2xl object-cover" />
        {caption && (
          <span className="rounded-2xl bg-neutral-900 px-3.5 py-2 text-[15px] whitespace-pre-wrap text-white">{caption}</span>
        )}
      </div>
    </div>
  );
}
