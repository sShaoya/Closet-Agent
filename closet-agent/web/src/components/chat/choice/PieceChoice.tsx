// Which of your clothes do you want to wear? One row of pictures per piece. The outfit starts by itself once every piece
// is chosen (useChatActions), except for two pairs of shoes and the like: then the user decides here.
import PieceRow from "@/components/chat/choice/PieceRow";
import ReviewButton from "@/components/chat/review/ReviewButton";
import { chooseAgain, clashText, isChoiceComplete, pickPiece, removeRow } from "@/lib/pieceChoice";
import type { PieceChoice as Choice } from "@/lib/types";

export default function PieceChoice({
  choice,
  isBusy,
  updateChoice,
  makeOutfit,
}: {
  choice: Choice;
  isBusy: boolean;
  updateChoice: (c: Choice) => void; // also starts the outfit when the choice is complete
  makeOutfit: (c: Choice) => void; // start it now, as chosen
}) {
  const isEditable = choice.status === "choosing" && !isBusy;
  const isReady = isEditable && isChoiceComplete(choice);
  const clash = clashText(choice);
  const hasSeveralRows = choice.rows.length > 1;

  const handleMakeOutfit = () => makeOutfit(choice);
  const handleChooseAgain = () => updateChoice(chooseAgain(choice));

  return (
    <div className="mt-2 space-y-3">
      {choice.rows.map((row, i) => (
        <PieceRow
          key={`${i}-${row.name}`}
          row={row}
          isEditable={isEditable}
          pick={(itemId) => updateChoice(pickPiece(choice, i, itemId))}
          remove={hasSeveralRows ? () => updateChoice(removeRow(choice, i)) : undefined}
        />
      ))}

      {isReady && clash && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <p>{clash}. Use both?</p>
          <ReviewButton onClick={handleMakeOutfit} isPrimary>
            Yes, use both
          </ReviewButton>
          <ReviewButton onClick={handleChooseAgain}>Choose again</ReviewButton>
        </div>
      )}
      {/* Complete, no clash, and still not started: the last try failed. */}
      {isReady && !clash && (
        <ReviewButton onClick={handleMakeOutfit} isPrimary>
          Try again
        </ReviewButton>
      )}
    </div>
  );
}
