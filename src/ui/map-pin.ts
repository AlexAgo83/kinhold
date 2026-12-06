/** On the map the figure is a few pixels tall: a pin marks it. Call with no point to hide the pin. */
export function mapPin(canvas: HTMLCanvasElement) {
	const pin = document.createElement("div");
	pin.className = "kf-map-pin";
	pin.setAttribute("aria-hidden", "true");
	canvas.after(pin);
	return (at?: { x: number; y: number }) => {
		pin.hidden = !at;
		if (!at) return;
		pin.style.left = `${at.x}px`;
		pin.style.top = `${at.y}px`;
	};
}
