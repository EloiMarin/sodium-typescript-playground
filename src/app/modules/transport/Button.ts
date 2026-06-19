import { Cell, Stream, StreamSink } from "sodiumjs";

import pixi from "./pixi";
import {SelfDisposingContainer} from "../../../lib/display/SelfDisposingContainer"

export class Button extends SelfDisposingContainer {
    private unlisten:() => void;

    private _sPressed:StreamSink<boolean>;

    constructor(label: string, pressedOverride: Stream<boolean> = new StreamSink<boolean>()) {
        super();

        //dispatch changes when clicked
        this._sPressed = new StreamSink<boolean>();
        this.on('pointerdown', () => this._sPressed.send(true));
        this.on('pointerup', () => this._sPressed.send(false));
        this.interactive = this.buttonMode = true;

        //re-render when the cell is updated
        this.unlisten =
            this._sPressed
                .merge(pressedOverride, (a, b) => b)
                .listen(isPressed => this.render(label, isPressed));

        //initial render is required to get the width
        this.render(label, false);
    }

    public get sPressed(): Stream<boolean> {
        return this._sPressed;
    }

    render(label:string, selected:boolean) {
        this.removeChildren();
        this.addChild(pixi.Button(label, selected));
    }

    dispose() {
        this.unlisten();
    }
}
