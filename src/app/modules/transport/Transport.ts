import * as R from "ramda";
import { Stream, Transaction, CellLoop } from "sodiumjs";

import pixi from "./pixi";
import { Button } from "./Button";
import { Ticker } from "../../../lib/time/Ticker";
import { SelfDisposingContainer } from "../../../lib/display/SelfDisposingContainer";
import { CanvasWidth, CanvasHeight } from "../../main/Main";

const SPEED = 10;
const WIDTH = 10;
const HEIGHT = 400;

const xMin = WIDTH / 2;

interface Motion {
    x:number;
    v:number;
}

function c_accumulator<T>(stream, updateFn, initialValue) {
    const cLoop = new CellLoop<T>();
    const sCounter = stream.snapshot(cLoop, updateFn);
    cLoop.loop(sCounter.hold(initialValue));
    return cLoop;
}

function s_accumulator<T>(stream, updateFn, initialValue) {
    const cLoop = new CellLoop<T>();
    const sCounter = stream.snapshot(cLoop, updateFn);
    cLoop.loop(sCounter.hold(initialValue));
    return sCounter;
}

function counter(stream, initialValue = 0) {
    return s_accumulator(stream, (counter, _) => counter + 1, initialValue);
}

export class Transport extends SelfDisposingContainer {
    private _dispose: () => void;

    constructor() {
        super();

        const button = new Button("Frame");
        button.y = CanvasHeight / 4 - HEIGHT / 4;
        this.addChild(button);

        const transport = pixi.Transport(WIDTH, HEIGHT);
        transport.y = CanvasHeight / 2 - HEIGHT / 2;
        this.addChild(transport);

        const unlisteners = new Array<() => void>();

        Transaction.run((): void => {
            const cMotion = c_accumulator<Motion>(
                counter(
                    button.sPressed
                      .filter(x => x === true)
                      .map(() => null)
                ),
                this.getMotion,
                { x: xMin, v: SPEED }
            );

            unlisteners.push(
              cMotion.listen(motion => transport.x = motion.x)
            );
        });

        this._dispose = () => {
            unlisteners.forEach(unlistener => unlistener());
            this.removeChild(transport);
            this.removeChild(button);
        }
    }

    getMotion(dt:number, _motion:Motion):Motion {
        const xMax = CanvasWidth - WIDTH / 2;
        const xUpdate = R.clamp(xMin, xMax, _motion.x + dt * _motion.v);
        const motion = R.set(R.lensProp("x"), xUpdate, _motion);

        if(motion.x == xMin || motion.x == xMax) {
            motion.v *= -1;
        }

        return motion;
    }

    dispose() {
        this._dispose();
    }
}
