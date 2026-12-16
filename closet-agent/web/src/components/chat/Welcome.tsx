// Shown in an empty chat.
import { Camera, Menu } from "lucide-react";

const inline = "inline align-[-2px]";

export default function Welcome() {
  return (
    <div className="mt-10 text-center">
      <p className="text-lg font-medium">Hi! I&apos;m your Closet Agent.</p>
      <p className="mt-2 text-sm text-neutral-500">
        Attach a photo of today&apos;s outfit with the camera button{" "}
        <span className="whitespace-nowrap">
          <Camera size={15} className={inline} />,
        </span>{" "}
        tap Send, and I&apos;ll find the pieces in your wardrobe.
        <br />
        Browse your clothes, wear stats and outfit calendar from the menu on the left (the <Menu
          size={15}
          className={inline}
        />{" "}
        button on a phone).
      </p>
    </div>
  );
}
