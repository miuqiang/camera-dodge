# Camera Dodge

Neon Dodge is a browser-based body-control game. Move left and right in front of your camera to steer and dodge obstacles. You can also use the arrow keys.

## Play

Open the public GitHub Pages site:

https://miuqiang.github.io/camera-dodge/

Choose **启动体感** and allow camera access, then press **开始游戏**. The browser asks for camera permission only after you start it. Use the speaker button to toggle the synthesized music and sound effects.

Green first-aid pickups restore one life, up to five. If health is full, collecting one awards bonus points instead. Obstacles gradually fall faster as the game goes on.

## Run locally

Serve this directory over localhost (camera access requires a secure context), for example:

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000.
