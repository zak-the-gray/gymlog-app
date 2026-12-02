/* anatomy.js — muscle-map plates.
   A raster anatomical render carries the detail; SVG regions sit on top and are
   blended with multiply, so the striations show through the colour rather than
   being painted over. Every region carries data-m="<group>"; highlight with
   data-hl="p" (target) or "s" (assisting), or set an inline fill for heat. */
(function (w) {
  'use strict';

  var FRONT = "<svg viewBox=\"0 0 405 771\" class=\"anat\" preserveAspectRatio=\"xMidYMid meet\"><image href=\"assets/anat-front.png\" x=\"0\" y=\"0\" width=\"405\" height=\"771\"/><g class=\"ov\"><g><path data-m=\"neck\" d=\"M183 84 C181 96 179 106 176 114 L196 118 L198 84 Z\"/><path data-m=\"traps\" d=\"M198 104 L180 108 C166 118 148 126 128 136 L130 150 C154 143 178 133 198 128 Z\"/><path data-m=\"front_delts\" d=\"M130 132 C110 143 99 160 98 180 C99 196 106 208 118 212 C133 208 143 192 146 170 C148 151 141 139 132 130 Z\"/><path data-m=\"side_delts\" d=\"M128 133 C110 143 99 160 98 180 C99 195 105 207 116 212 C111 196 110 176 114 160 C117 148 122 139 128 133 Z\"/><path data-m=\"chest\" d=\"M199 121 C178 117 158 122 148 133 C140 148 140 168 147 184 C160 196 182 200 199 196 Z\"/><path data-m=\"abs\" d=\"M199 193 L175 196 C170 224 170 262 175 290 C182 302 194 304 199 302 Z\"/><path data-m=\"obliques\" d=\"M173 197 C158 205 150 224 151 248 C153 272 161 291 173 301 L176 288 C165 275 159 251 161 227 C162 211 167 202 173 197 Z\"/><path data-m=\"biceps\" d=\"M145 172 C128 182 110 202 96 226 C86 246 78 266 74 282 C84 290 98 287 105 276 C116 254 132 232 149 214 Z\"/><path data-m=\"forearms\" d=\"M73 288 C60 307 48 330 41 350 C48 360 60 361 68 354 C78 336 90 316 102 302 L92 286 Z\"/><path data-m=\"abductors\" d=\"M150 338 C137 349 129 366 127 386 L144 388 C146 369 152 354 161 343 Z\"/><path data-m=\"quads\" d=\"M148 344 C132 372 124 412 126 452 C128 484 138 502 152 510 C170 510 182 498 183 482 C183 438 185 390 187 346 Z\"/><path data-m=\"adductors\" d=\"M187 346 C191 380 191 414 187 442 L199 446 L199 346 Z\"/><path data-m=\"calves\" d=\"M133 552 C120 580 112 612 114 642 C118 666 127 682 138 688 C149 686 154 673 152 657 C149 627 153 590 159 558 Z\"/></g><g transform=\"translate(405.0,0) scale(-1,1)\"><path data-m=\"neck\" d=\"M183 84 C181 96 179 106 176 114 L196 118 L198 84 Z\"/><path data-m=\"traps\" d=\"M198 104 L180 108 C166 118 148 126 128 136 L130 150 C154 143 178 133 198 128 Z\"/><path data-m=\"front_delts\" d=\"M130 132 C110 143 99 160 98 180 C99 196 106 208 118 212 C133 208 143 192 146 170 C148 151 141 139 132 130 Z\"/><path data-m=\"side_delts\" d=\"M128 133 C110 143 99 160 98 180 C99 195 105 207 116 212 C111 196 110 176 114 160 C117 148 122 139 128 133 Z\"/><path data-m=\"chest\" d=\"M199 121 C178 117 158 122 148 133 C140 148 140 168 147 184 C160 196 182 200 199 196 Z\"/><path data-m=\"abs\" d=\"M199 193 L175 196 C170 224 170 262 175 290 C182 302 194 304 199 302 Z\"/><path data-m=\"obliques\" d=\"M173 197 C158 205 150 224 151 248 C153 272 161 291 173 301 L176 288 C165 275 159 251 161 227 C162 211 167 202 173 197 Z\"/><path data-m=\"biceps\" d=\"M145 172 C128 182 110 202 96 226 C86 246 78 266 74 282 C84 290 98 287 105 276 C116 254 132 232 149 214 Z\"/><path data-m=\"forearms\" d=\"M73 288 C60 307 48 330 41 350 C48 360 60 361 68 354 C78 336 90 316 102 302 L92 286 Z\"/><path data-m=\"abductors\" d=\"M150 338 C137 349 129 366 127 386 L144 388 C146 369 152 354 161 343 Z\"/><path data-m=\"quads\" d=\"M148 344 C132 372 124 412 126 452 C128 484 138 502 152 510 C170 510 182 498 183 482 C183 438 185 390 187 346 Z\"/><path data-m=\"adductors\" d=\"M187 346 C191 380 191 414 187 442 L199 446 L199 346 Z\"/><path data-m=\"calves\" d=\"M133 552 C120 580 112 612 114 642 C118 666 127 682 138 688 C149 686 154 673 152 657 C149 627 153 590 159 558 Z\"/></g></g></svg>";
  var BACK  = "<svg viewBox=\"0 0 393 779\" class=\"anat\" preserveAspectRatio=\"xMidYMid meet\"><image href=\"assets/anat-back.png\" x=\"0\" y=\"0\" width=\"393\" height=\"779\"/><g class=\"ov\"><g><path data-m=\"traps\" d=\"M193 100 L172 106 C162 122 148 138 128 152 C150 168 172 188 193 210 Z\"/><path data-m=\"rear_delts\" d=\"M126 138 C106 148 92 165 88 186 C89 203 97 214 110 218 C125 213 136 197 139 176 C141 158 135 146 128 137 Z\"/><path data-m=\"side_delts\" d=\"M124 139 C106 149 92 165 88 186 C89 202 96 213 108 218 C103 201 103 181 107 165 C111 153 117 145 124 139 Z\"/><path data-m=\"lats\" d=\"M186 152 C160 160 136 174 127 194 C121 218 128 248 142 270 C160 292 179 304 193 309 L193 288 C174 272 160 246 158 218 C157 194 168 172 186 160 Z\"/><path data-m=\"triceps\" d=\"M140 176 C124 188 108 208 95 230 C85 250 78 268 75 283 C85 291 98 288 105 277 C116 255 130 234 145 217 Z\"/><path data-m=\"forearms\" d=\"M74 289 C61 308 49 331 42 351 C49 361 61 362 69 355 C79 337 91 317 103 303 L93 287 Z\"/><path data-m=\"lower_back\" d=\"M193 218 C178 226 166 242 162 262 C163 286 175 304 193 314 Z\"/><path data-m=\"abductors\" d=\"M148 320 C132 330 122 348 121 370 L140 372 C143 351 151 336 162 326 Z\"/><path data-m=\"glutes\" d=\"M193 320 C166 324 141 338 129 364 C123 392 133 420 152 436 C170 446 187 442 193 430 Z\"/><path data-m=\"hamstrings\" d=\"M134 440 C120 472 113 510 116 548 C120 574 130 590 143 596 C159 594 166 580 164 562 C159 520 162 478 168 442 Z\"/><path data-m=\"calves\" d=\"M112 600 C99 626 91 654 93 680 C98 702 108 716 120 720 C131 717 136 704 134 688 C130 660 134 628 140 604 Z\"/></g><g transform=\"translate(393.0,0) scale(-1,1)\"><path data-m=\"traps\" d=\"M193 100 L172 106 C162 122 148 138 128 152 C150 168 172 188 193 210 Z\"/><path data-m=\"rear_delts\" d=\"M126 138 C106 148 92 165 88 186 C89 203 97 214 110 218 C125 213 136 197 139 176 C141 158 135 146 128 137 Z\"/><path data-m=\"side_delts\" d=\"M124 139 C106 149 92 165 88 186 C89 202 96 213 108 218 C103 201 103 181 107 165 C111 153 117 145 124 139 Z\"/><path data-m=\"lats\" d=\"M186 152 C160 160 136 174 127 194 C121 218 128 248 142 270 C160 292 179 304 193 309 L193 288 C174 272 160 246 158 218 C157 194 168 172 186 160 Z\"/><path data-m=\"triceps\" d=\"M140 176 C124 188 108 208 95 230 C85 250 78 268 75 283 C85 291 98 288 105 277 C116 255 130 234 145 217 Z\"/><path data-m=\"forearms\" d=\"M74 289 C61 308 49 331 42 351 C49 361 61 362 69 355 C79 337 91 317 103 303 L93 287 Z\"/><path data-m=\"lower_back\" d=\"M193 218 C178 226 166 242 162 262 C163 286 175 304 193 314 Z\"/><path data-m=\"abductors\" d=\"M148 320 C132 330 122 348 121 370 L140 372 C143 351 151 336 162 326 Z\"/><path data-m=\"glutes\" d=\"M193 320 C166 324 141 338 129 364 C123 392 133 420 152 436 C170 446 187 442 193 430 Z\"/><path data-m=\"hamstrings\" d=\"M134 440 C120 472 113 510 116 548 C120 574 130 590 143 596 C159 594 166 580 164 562 C159 520 162 478 168 442 Z\"/><path data-m=\"calves\" d=\"M112 600 C99 626 91 654 93 680 C98 702 108 716 120 720 C131 717 136 704 134 688 C130 660 134 628 140 604 Z\"/></g></g></svg>";

  function figure(view, primary, secondary) {
    var wrap = document.createElement('div');
    wrap.className = 'anat-fig';
    wrap.innerHTML = (view === 'back' ? BACK : FRONT);
    var p = primary || [], s = secondary || [];
    wrap.querySelectorAll('[data-m]').forEach(function (el) {
      var k = el.getAttribute('data-m');
      if (p.indexOf(k) > -1) el.setAttribute('data-hl', 'p');
      else if (s.indexOf(k) > -1) el.setAttribute('data-hl', 's');
    });
    return wrap;
  }

  function pair(primary, secondary, opts) {
    opts = opts || {};
    var box = document.createElement('div');
    box.className = 'anat-pair' + (opts.compact ? ' is-compact' : '');
    box.appendChild(figure('front', primary, secondary));
    box.appendChild(figure('back', primary, secondary));
    return box;
  }

  /* Heat map: {muscleKey: 0..1} by relative training volume. */
  function heat(view, load) {
    var wrap = document.createElement('div');
    wrap.className = 'anat-fig';
    wrap.innerHTML = (view === 'back' ? BACK : FRONT);
    wrap.querySelectorAll('[data-m]').forEach(function (el) {
      var v = load[el.getAttribute('data-m')] || 0;
      if (v <= 0) return;
      el.style.fill = ramp(v);
      el.style.fillOpacity = 0.30 + v * 0.45;
    });
    return wrap;
  }

  function ramp(t) {
    t = Math.max(0, Math.min(1, t));
    var stops = [
      [0.00, [150, 176, 200]],
      [0.35, [ 96, 150, 190]],
      [0.60, [232, 161,  59]],
      [0.80, [224,  93,  49]],
      [1.00, [200,  36,  32]]
    ];
    for (var i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        var a = stops[i - 1], b = stops[i];
        var f = (t - a[0]) / (b[0] - a[0]);
        return 'rgb(' + a[1].map(function (c, j) {
          return Math.round(c + (b[1][j] - c) * f);
        }).join(',') + ')';
      }
    }
    return 'rgb(200,36,32)';
  }

  w.Anatomy = { figure: figure, pair: pair, heat: heat, ramp: ramp };
})(window);
