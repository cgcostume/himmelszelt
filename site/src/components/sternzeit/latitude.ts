import { find } from "../dom";
import { paintRange } from "../range";
import { onChange, state, update } from "./state";

/** Wires every latitude slider on the page: it sets the place's latitude, whole degrees at a time; the longitude stays. */
export function latitudeSliders() {
    for (const label of document.querySelectorAll("[data-latitude]")) {
        if (label.hasAttribute("data-wired")) continue;
        label.setAttribute("data-wired", "");
        const input = find<HTMLInputElement>('[data-field="latitude"]', label);
        const output = find('[data-field="latitudeValue"]', label);
        input.addEventListener("input", () => update({ latitude: Number(input.value) }));
        const render = () => {
            if (input.value !== String(state.latitude)) input.value = String(state.latitude);
            paintRange(input);
            const text = `${Math.abs(state.latitude).toFixed(1)}° ${state.latitude < 0 ? "S" : "N"}`;
            if (output.textContent !== text) output.textContent = text;
        };
        onChange(render);
        render();
    }
}
