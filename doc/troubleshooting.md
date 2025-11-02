# Troubleshooting Guide

## Camera/Microphone Access Issues

### "No camera or microphone found" Error

This error typically occurs in one of these scenarios:

#### 1. WSL2/Docker Environment

**Problem**: WSL2 and Docker containers cannot directly access host hardware devices by default.

**Solutions**:

**Option A: Use Browser on Windows Host**
- Access the application from Windows host browser (not WSL)
- Use `localhost:3000` or the network IP shown by Vite
- Example: `http://172.29.242.166:3000` (check Vite output)

**Option B: Configure Docker to Access Devices** (Advanced)
- Requires `--device` flags and potentially USB passthrough
- For WSL2, this is complex and may require WSL2 USB support

**Option C: Use Remote Browser**
- Use a remote desktop/VNC connection
- Or run browser directly on Windows and access Docker container

#### 2. No Physical Devices Connected

- Ensure camera/microphone is physically connected
- Check Device Manager (Windows) or `lsusb` (Linux) to verify device detection
- Try unplugging and reconnecting the device

#### 3. Browser Permissions

1. **Check browser settings**:
   - Chrome: `chrome://settings/content/camera`
   - Firefox: `about:preferences#privacy` ? Permissions
   - Edge: `edge://settings/content/camera`

2. **Clear site permissions and re-allow**:
   - Go to site settings
   - Remove the site
   - Reload and allow permissions again

#### 4. Device Already in Use

- Close other applications using camera/microphone (Zoom, Teams, Skype, etc.)
- Check Task Manager for processes using camera
- Restart browser if needed

#### 5. Browser Compatibility

- Ensure using a modern browser:
  - Chrome 60+
  - Firefox 55+
  - Edge 79+
  - Safari 14.3+

#### 6. HTTPS/Localhost Requirement

- Camera access requires **secure context**:
  - ? `https://`
  - ? `http://localhost`
  - ? `http://127.0.0.1`
  - ? `http://` (other domains)

### Recommended Setup for WSL2/Docker

1. **Access from Windows Host Browser**:
   ```bash
   # In Docker container, note the Network URL from Vite output
   # Use that URL in Windows browser
   # Example: http://172.29.242.166:3000
   ```

2. **Port Forwarding** (if needed):
   ```bash
   # Ensure port 3000 is accessible from Windows
   # WSL2 should forward ports automatically, but verify
   ```

3. **Test with Simple HTML**:
   ```html
   <!-- Create test.html -->
   <video id="video" autoplay></video>
   <script>
     navigator.mediaDevices.getUserMedia({ video: true })
       .then(stream => {
         document.getElementById('video').srcObject = stream;
       })
       .catch(err => console.error(err));
   </script>
   ```

## Development Tips

### Check Device Availability

Open browser console and run:
```javascript
navigator.mediaDevices.enumerateDevices()
  .then(devices => {
    console.log('Video devices:', devices.filter(d => d.kind === 'videoinput'));
    console.log('Audio devices:', devices.filter(d => d.kind === 'audioinput'));
  });
```

### Check Permissions Status

```javascript
navigator.permissions.query({ name: 'camera' }).then(result => {
  console.log('Camera permission:', result.state);
});
navigator.permissions.query({ name: 'microphone' }).then(result => {
  console.log('Microphone permission:', result.state);
});
```

## Common Error Messages

| Error | Cause | Solution |
|-------|-------|----------|
| `NotAllowedError` | Permission denied | Allow in browser settings |
| `NotFoundError` | No device | Connect device or use Windows browser |
| `NotReadableError` | Device in use | Close other apps |
| `OverconstrainedError` | Settings not supported | Use default device selection |
