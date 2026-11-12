import revenue from "./data/revenue.json" assert { type: "json" };
import { barChart } from "./charts.js";

const total = revenue.months.reduce((n, m) => n + m.widgets + m.gadgets + m.gizmos, 0);
document.querySelector("#cards").innerHTML = `<div class="card">Total revenue<br><strong>$${total}</strong></div>`;
document.querySelector("#charts").append(barChart(revenue.months.map(m => ({ label: m.month, value: m.widgets + m.gadgets + m.gizmos })), "Total revenue by month"));
