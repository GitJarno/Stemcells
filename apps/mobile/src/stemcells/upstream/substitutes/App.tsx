// Replaces `App.tsx` (`substitutes.cjs`) for `index.ts`, which registers it: upstream's app with
// the opening over it (`opening/Opening.tsx`), outside its providers so it draws from the very
// first commit, the launch screen's own picture.
import Upstream from "../../../App";
import { holdForFirstRoute } from "../../opening/firstRoute";
import { Opening } from "../../opening/Opening";

holdForFirstRoute();

export default function App() {
  return (
    <>
      <Upstream />
      <Opening />
    </>
  );
}
