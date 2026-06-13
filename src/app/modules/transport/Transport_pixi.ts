export function Transport_pixi(width: number, height: number): PIXI.Graphics {
    const graphics = new PIXI.Graphics();
    graphics.beginFill(0xFF0000);
    graphics.drawRect(-width / 2, 0, width, height);
    graphics.endFill();
    return graphics;
}
