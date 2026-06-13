import * as R from "ramda";

import { Ticker } from "../../../lib/time/Ticker";
import { Transport_pixi } from "./Transport_pixi";
import { CanvasWidth, CanvasHeight } from "../../main/Main";
import { Stream, Transaction, CellLoop } from "sodiumjs";
import { SelfDisposingContainer } from "../../../lib/display/SelfDisposingContainer";

const SPEED = 10;
const WIDTH = 10;
const HEIGHT = 400;

interface Motion {
    x:number;
    v:number;
}

export class Transport extends SelfDisposingContainer {
    private _dispose: () => void;

    constructor() {
        super();

        const ticker = new Ticker();
        const transport_pixi = Transport_pixi(WIDTH, HEIGHT);

        this.addChild(transport_pixi);

        this.y = CanvasHeight / 2 - HEIGHT / 2;

        const unlisteners = new Array<() => void>();

        Transaction.run((): void => {
            const cMotion = new CellLoop<Motion>();
            const sUpdate = ticker.sTicks.snapshot(cMotion, (dt, motion) => this.getMotion(dt, motion));
            cMotion.loop(sUpdate.hold({
                x: 0,
                v: SPEED
            }));
            unlisteners.push(
              cMotion.listen(motion => this.x = motion.x)
            );
        });

        this._dispose = () => {
            unlisteners.forEach(unlistener => unlistener());
            this.removeChild(transport_pixi);
            ticker.dispose();
        }
    }

    getMotion(dt:number, _motion:Motion):Motion {
        const xMin = WIDTH / 2;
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
