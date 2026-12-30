# Camera Dodge

Neon Dodge is a browser-based body-control game. Move left and right in front of your camera to steer and dodge obstacles. You can also use the arrow keys.

## Play

Open the public GitHub Pages site:

https://miuqiang.github.io/camera-dodge/

Choose **启动体感** and allow camera access, then press **开始游戏**. The browser asks for camera permission only after you start it. Use the speaker button to toggle the synthesized music and sound effects.

Collect green health pickups to restore lives (up to five), earn near-miss combo points, and complete rotating round missions. Shield and slow-motion pickups provide temporary advantages. Obstacles accelerate as the round continues.

## Run locally

Serve this directory over localhost (camera access requires a secure context), for example:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.
