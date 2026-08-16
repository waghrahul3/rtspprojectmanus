# Status synchronization

The camera dashboard refreshes its typed camera-list query every **one second** while it is open. For each camera that is `connecting` or `live`, the application backend reads the authenticated dedicated-media-service status endpoint, persists the returned state, and supplies the refreshed value to the browser without a page reload.

This is deliberate short-interval polling rather than a browser WebSocket. It keeps the initial web application stateless and avoids publishing stream events to unauthenticated clients. The media service remains authoritative for `ffmpeg` lifecycle state, while the application database remains the durable dashboard read model. A future push channel can be layered on the same status contract if operator-scale latency demands it.
