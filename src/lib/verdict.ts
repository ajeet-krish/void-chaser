export type VerdictState = "success" | "failure";

export interface Verdict {
  head: string;
  detail: string;
  state: VerdictState;
}

export const VERDICTS: readonly Verdict[] = [
  { head: "You made orbit!", detail: "Your rocket is circling Earth. Try a lighter or heavier launch next.", state: "success" },
  { head: "Earth escape achieved", detail: "Your rocket left Earth heading outward. A real lunar mission times the burn so the Moon is there on arrival, this model shows the miss.", state: "success" },
  { head: "You escaped Earth!", detail: "You are sailing into deep space.", state: "success" },
  { head: "Back to Earth.", detail: "Your rocket came down. Add more fuel or a steeper launch.", state: "failure" },
  { head: "You fell short.", detail: "Almost. Give it more power or fuel.", state: "failure" },
  { head: "You missed it.", detail: "The target slipped by. Adjust your launch.", state: "failure" },
  { head: "Out of time.", detail: "The mission ran too long. Try more power.", state: "failure" },
  { head: "It never left the pad.", detail: "Too heavy. Raise power or lower fuel.", state: "failure" }
];

const DEBRIEFS: Record<string, string> = {
  orbit: "Orbit confirmed: your power, fuel, and 5-degree climb lifted the rocket to about 7,200 km, and it now circles Earth about twice. Honest caveat: this is a teaching toy with simplified physics and one non-stop burn, not mission planning. Next, try raising the fuel dial a little to see if the loop evens out.",
  moon: "Good work, flight crew: the rocket broke free of Earth's pull and headed toward the Moon from a 10 degree launch angle. Remember, this is a simplified game, not a real Moon landing; success means escaping Earth in the right direction. Next, try a slightly shallower angle to see how your path changes.",
  mars: "Good news, flight: you cleared Earth's pull and broke free, with the 10 degree launch angle doing its job. Remember, this is a teaching toy, not mission planning, and Mars is only a direction marker, not a real arrival. Next, try a steeper angle and watch how your escape path changes.",
  deep: "Excellent work, crew: you broke free of Earth's pull and are headed into deep space. Honest caveat: this is a teaching toy, not mission planning, and its space is a simplified, flat picture. Next, try nudging the angle dial a few degrees steeper and see how your route shifts.",
  fallback: "Falls Back came down because the climb was too shallow, and gravity pulled it back before it gained enough speed to escape. Tossing a ball almost flat works the same way: the push runs mostly sideways while gravity keeps tugging it down. Raise the launch angle to around 45 degrees and fly again."
};

export function debriefFor(dest: number, status: number): string {
  const key = status === 0
    ? "orbit"
    : status === 1
      ? "moon"
      : status === 2
        ? (dest === 2 ? "mars" : "deep")
        : "fallback";
  return DEBRIEFS[key] || DEBRIEFS.orbit;
}
