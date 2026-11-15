import { CircleUserRound, Clock3, Coins, Route } from "lucide-react";
import type { ResidentSnapshot } from "../../shared/contracts";

export function ResidentInspector({ resident }: { readonly resident?: ResidentSnapshot }) {
  return (
    <section className="inspector-panel" aria-labelledby="resident-title">
      <p className="eyebrow">Resident inspector</p>
      {resident ? (
        <>
          <div className="resident-heading">
            <span><CircleUserRound size={24} aria-hidden="true" /></span>
            <div><h2 id="resident-title">{resident.name}</h2><code>{resident.id}</code></div>
          </div>
          <dl className="resident-facts">
            <div><dt>Age</dt><dd>{resident.age}</dd></div>
            <div><dt>Household</dt><dd>{resident.household.replace("household-", "")}</dd></div>
          </dl>
          <div className="inspector-block"><h3><Clock3 size={15} aria-hidden="true" /> Now</h3><p>{resident.activity}</p></div>
          <div className="inspector-block"><h3><Coins size={15} aria-hidden="true" /> Yesterday's income</h3><p>{resident.yesterdayIncome} ¤</p></div>
          <div className="inspector-block"><h3><Route size={15} aria-hidden="true" /> Today's choices</h3><ul>{resident.todayChoices.map((choice) => <li key={choice}>{choice}</li>)}</ul></div>
          <div className="choice-reason"><strong>Why this choice?</strong><p>{resident.reason}</p></div>
        </>
      ) : (
        <div className="empty-inspector"><h2 id="resident-title">No resident selected</h2><p>Choose a marker on the map or a linked chronicle entry.</p></div>
      )}
    </section>
  );
}

