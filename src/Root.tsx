import "./index.css";
import { SucKhoeLongCompositions } from "./SucKhoeLongComposition";
import { CinematicTeaserComposition } from "./teaser/CinematicTeaserComposition";

// Truyen Ma Dai Ky long-form pipeline is the only live channel —
// all other channel compositions were removed 2026-11-28.
export const RemotionRoot: React.FC = () => {
  return (
    <>
      <SucKhoeLongCompositions />
      <CinematicTeaserComposition />
    </>
  );
};
