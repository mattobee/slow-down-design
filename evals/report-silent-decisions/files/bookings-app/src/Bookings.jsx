import { Button } from "../design-system/Button";

export function Bookings({ bookings, onCancel }) {
  return (
    <ul>
      {bookings.map((b) => (
        <li key={b.id}>
          {b.className}, {b.startsAt}
          <Button variant="secondary" onClick={() => onCancel(b.id)}>Cancel</Button>
        </li>
      ))}
    </ul>
  );
}
