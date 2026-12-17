/**
 * Live example of the interactive price lines plugin (also the catalog preview page).
 *
 * @author Oliver Seidel
 * @copyright 2026 Oliver Seidel
 * @license Apache-2.0
 */
import { ColorType, LineSeries, type UTCTimestamp, createChart } from 'lightweight-charts';
import {
	InteractivePriceLines,
	type InteractivePriceLineAnchor,
	type InteractivePriceLineOptions,
} from '../interactive-price-lines';

// Canvas cannot evaluate `var(--x)`: resolve host tokens to plain strings, as the host does.
const token = (name: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

const BACKGROUND = token('--bg-0');
const DEMO_COLORS = {
	alert: token('--yellow'),
	buy: token('--green'),
	sell: token('--red'),
	trailing: token('--orange'),
	sellLimit: token('--accent'),
	holding: token('--text-secondary'),
};
const FONT_COLOR = token('--text-primary');

// Host responsibility: holding values are display strings, formatted (and kept current) by the host.
const HOLDING_EXTRA = { holdingAmount: '123', holdingAbsGain: '+123,12', holdingRelGain: '+13,12 %' };

// Right-label SVG icons: `currentColor` follows `rightLabelColor`, fixed colours stay as they are.
const ICONS = {
	bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
	warning: '<svg viewBox="0 0 24 24"><path fill="#f0be3c" d="M12 2 1 21h22z"/><path stroke="#040506" stroke-width="2" d="M12 9v5m0 3v1"/></svg>',
};

// Shared styling: semi-bold label, regular values (quantity, order value, holding values).
const STYLE = { fontColor: FONT_COLOR, fontWeightLabel: 600, fontWeightValues: 'normal' } as const;

export const DEMO_LINES: InteractivePriceLineOptions[] = [
	{ id: 'alert', price: 102.5, colorPriceLine: DEMO_COLORS.alert, ...STYLE, label: 'Alert', quantity: '', actions: ['cancel'], lineType: 'alert', rightLabel: '⏲' },
	{ id: 'buy-limit', price: 96.5, colorPriceLine: DEMO_COLORS.buy, ...STYLE, label: 'Buy Limit', quantity: '4', actions: ['cancel', 'confirm'], lineType: 'order', confirmed: false, showOrderValue: true },
	{ id: 'buy-stop', price: 105, colorPriceLine: DEMO_COLORS.buy, ...STYLE, label: 'Buy Stop', quantity: '4', actions: ['cancel', 'confirm'], lineType: 'order', confirmed: true, showOrderValue: true, priceLineWidth: 2, infoBoxLineWidth: 2 },
	{ id: 'sell-stop-loss', price: 94, colorPriceLine: DEMO_COLORS.sell, ...STYLE, label: 'Stop Loss', quantity: '4', actions: ['cancel', 'confirm'], lineType: 'order', confirmed: true, showOrderValue: true, rightLabel: 'Live', rightLabelSize: 12, rightLabelFontWeight: 600, rightLabelSVGIcons: [ICONS.bell, ICONS.warning] },
	{ id: 'sell-trailing-stop', price: 91.5, colorPriceLine: DEMO_COLORS.trailing, ...STYLE, label: 'Trailing Stop', quantity: '', actions: ['cancel', 'confirm'], lineType: 'order', confirmed: false },
	{ id: 'sell-limit', price: 108, colorPriceLine: DEMO_COLORS.sellLimit, ...STYLE, label: 'Sell Limit', quantity: '4', actions: ['cancel', 'confirm'], lineType: 'order', confirmed: true, showOrderValue: true, backgroundColor: token('--bg-2') },
	{ id: 'holding', price: 97.8, colorPriceLine: DEMO_COLORS.holding, ...STYLE, label: 'Owned', extraData: HOLDING_EXTRA, lineType: 'holding' },
];

const container = document.getElementById('chart') as HTMLElement;
const chart = createChart(container, {
	autoSize: true,
	layout: { background: { type: ColorType.Solid, color: BACKGROUND }, textColor: token('--text-secondary'), fontFamily: token('--sans') },
	grid: { vertLines: { color: token('--hairline') }, horzLines: { color: token('--hairline') } },
});
const series = chart.addSeries(LineSeries, { color: '#2962FF' });
series.setData(Array.from({ length: 80 }, (_, index) => ({ time: (1704067200 + index * 86400) as UTCTimestamp, value: 100 + Math.sin(index / 5) * 10 })));
chart.timeScale().fitContent();

const lines = new InteractivePriceLines(container, {
	backgroundColor: BACKGROUND,
	fontFamily: token('--sans'),
	borderRadius: parseFloat(token('--radius-sm')),
});
series.attachPrimitive(lines);
for (const options of DEMO_LINES) lines.addLine(options);

// --- Host-owned editor (quantity / label / target price) ---
const editor = document.getElementById('editor') as HTMLFormElement;
const input = document.getElementById('value') as HTMLInputElement;
let commitEdit: ((value: string) => void) | null = null;

function openEditor(anchor: InteractivePriceLineAnchor, value: string, commit: (value: string) => void): void {
	commitEdit = commit;
	input.value = value;
	editor.style.left = `${anchor.left}px`;
	editor.style.top = `${anchor.top + anchor.height + 4}px`;
	editor.style.display = 'flex';
	input.focus(); input.select();
}
editor.addEventListener('submit', event => {
	event.preventDefault();
	commitEdit?.(input.value);
	commitEdit = null; editor.style.display = 'none';
});

lines.editRequested().subscribe(({ line, field, anchor }) => {
	openEditor(anchor, line[field], value => lines.updateLine(line.id, { [field]: value }));
});

// --- Host-owned business actions ---
lines.actionClicked().subscribe(({ line, action }) => {
	console.log(`${action}: ${line.id}`);
	if (action === 'cancel') lines.removeLine(line.id);
	// Simulated order commit; the plugin never sets `confirmed` itself.
	else lines.updateLine(line.id, { confirmed: true });
});
lines.dragStarted().subscribe(({ line }) => console.log(`${line.id}: drag started at ${line.price}`));
lines.priceChanged().subscribe(({ line, previousPrice }) => console.log(`${line.id}: ${previousPrice} → ${line.price}`));

// --- Host-owned context menu ---
const menu = document.getElementById('menu') as HTMLElement;
const colorCycle = Object.values(DEMO_COLORS).filter(color => color !== DEMO_COLORS.holding);
let alertCounter = 0;
const TEMPORARY_ID = 'temporary';

function closeMenu(): void { menu.style.display = 'none'; menu.replaceChildren(); }
function menuItem(text: string, run: () => void): void {
	const button = document.createElement('button');
	button.textContent = text;
	button.addEventListener('click', () => { closeMenu(); run(); });
	menu.append(button);
}
lines.contextMenuRequested().subscribe(({ price, line, clientX, clientY }) => {
	closeMenu();
	if (line !== null) {
		menuItem('Set target price…', () => openEditor({ left: clientX, top: clientY, width: 0, height: 0 }, line.price.toFixed(2), value => {
			const next = parseFloat(value);
			if (Number.isFinite(next)) lines.updateLine(line.id, { price: next });
		}));
		menuItem('Change colour', () => lines.updateLine(line.id, { colorPriceLine: colorCycle[(colorCycle.indexOf(line.colorPriceLine) + 1) % colorCycle.length] }));
		menuItem('Remove', () => lines.removeLine(line.id));
	} else if (price !== null) {
		// A `temporary` line is a controls-free placeholder, set and unset by the host only.
		menuItem(`Set temporary line at ${price.toFixed(2)}`, () => {
			if (lines.lines().some(existing => existing.id === TEMPORARY_ID)) lines.updateLine(TEMPORARY_ID, { price });
			else lines.addLine({ id: TEMPORARY_ID, price, lineType: 'temporary', colorPriceLine: DEMO_COLORS.holding, rightLabel: '◆', rightLabelSize: 12, priceLineWidth: 1 });
		});
		if (lines.lines().some(existing => existing.id === TEMPORARY_ID)) menuItem('Remove temporary line', () => lines.removeLine(TEMPORARY_ID));
		menuItem(`Add alert at ${price.toFixed(2)}`, () => lines.addLine({
			id: `alert-${++alertCounter}`, price, lineType: 'alert', colorPriceLine: DEMO_COLORS.alert, fontColor: FONT_COLOR, label: 'Alert', actions: ['cancel'],
		}));
	} else return;
	menu.style.left = `${clientX}px`; menu.style.top = `${clientY}px`; menu.style.display = 'flex';
});
document.addEventListener('pointerdown', event => { if (!menu.contains(event.target as Node)) closeMenu(); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') { closeMenu(); editor.style.display = 'none'; } });
