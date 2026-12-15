# Video assets

Assets for the feature and launch videos of tin.so.

## Plum wallpaper

The desktop background of the videos: black with a dark purple glow from the middle of the bottom edge.

| File                           | Size      | Use                                  |
| ------------------------------ | --------- | ------------------------------------ |
| `wallpaper-plum-3840x2160.png` | 3840×2160 | 16:9 videos and images               |
| `wallpaper-plum-3024x1964.png` | 3024×1964 | the full screen of a 14" MacBook Pro |

The glow is relative to the size of the image, so render a new file for another aspect ratio instead of a crop. The CSS:

```css
background: radial-gradient(110% 90% at 50% 100%, #3b2150 0%, transparent 65%), #110d17;
```

To render it at another size, put the CSS on the `body` of an HTML page with no margin, and take a screenshot with headless Chrome:

```sh
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=2560,1440 --screenshot=wallpaper-plum-2560x1440.png file:///path/to/plum.html
```
