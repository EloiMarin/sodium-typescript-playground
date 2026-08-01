export function Loop(beginX: number, endX: number, height: number): PIXI.Graphics {
    const graphics = new PIXI.Graphics();
    graphics.lineStyle(3, 0x000000, 1);
    graphics.moveTo(beginX, 0);
    graphics.lineTo(beginX, height);
    graphics.moveTo(endX, 0);
    graphics.lineTo(endX, height);
    return graphics;
}
