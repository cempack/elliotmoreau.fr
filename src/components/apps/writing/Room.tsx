import { SkyStage } from "@/components/os/SkyStage";
import "./room.css";

/** The library itself: violets on the wall, a window on the river, the cat asleep on the shelf. */
export function Room() {
  return (
    <div className="room" aria-hidden>
      <div className="room-window">
        <SkyStage scene="bay" />
        <i />
      </div>
      <span className="room-cat" />
    </div>
  );
}
