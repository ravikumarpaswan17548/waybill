const video = document.getElementById('camera-feed');
const captureBtn = document.getElementById('capture-btn');
const fileUpload = document.getElementById('file-upload');
const statusText = document.getElementById('status-text');

const homeScreen = document.getElementById('home-screen');
const cropScreen = document.getElementById('crop-screen');

const imageToCrop = document.getElementById('image-to-crop');
const cancelCropBtn = document.getElementById('cancel-crop-btn');
const scanCroppedBtn = document.getElementById('scan-cropped-btn');

// Rotation Elements
const rotateLeftBtn = document.getElementById('rotate-left');
const rotateRightBtn = document.getElementById('rotate-right');
const tiltSlider = document.getElementById('tilt-slider');

let cropper = null;
let baseRotation = 0; // Tracks 90-degree increments

const modal = document.getElementById('process-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const croppedPreviewCanvas = document.getElementById('cropped-preview');
const previewCtx = croppedPreviewCanvas.getContext('2d');
const debugText = document.getElementById('debug-text');
const modalStatus = document.getElementById('modal-status');

let fullImageDataUrl = null;

async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        video.srcObject = stream;
    } catch (err) {
        statusText.innerText = "Camera not available.";
        statusText.style.color = "red";
    }
}

// ==========================================
// Rotation Logic
// ==========================================
function updateRotation() {
    if (!cropper) return;
    const tilt = parseInt(tiltSlider.value) || 0;
    cropper.rotateTo(baseRotation + tilt);
}

rotateLeftBtn.addEventListener('click', () => {
    baseRotation -= 90;
    updateRotation();
});

rotateRightBtn.addEventListener('click', () => {
    baseRotation += 90;
    updateRotation();
});

tiltSlider.addEventListener('input', updateRotation);

// ==========================================
// Cropper Initialization
// ==========================================
function openCropper(imageData) {
    fullImageDataUrl = imageData; 
    imageToCrop.src = imageData;
    
    // Reset rotation variables
    baseRotation = 0;
    tiltSlider.value = 0;

    homeScreen.style.display = "none";
    cropScreen.style.display = "block";

    if (cropper) { cropper.destroy(); }
    cropper = new Cropper(imageToCrop, {
        viewMode: 1, dragMode: 'move', autoCropArea: 0.4, restore: false,
        guides: true, center: true, highlight: false, cropBoxMovable: true, cropBoxResizable: true,
        background: false
    });
}

cancelCropBtn.addEventListener('click', () => {
    cropScreen.style.display = "none";
    homeScreen.style.display = "block";
    if (cropper) cropper.destroy();
});

// ==========================================
// OCR Logic
// ==========================================
scanCroppedBtn.addEventListener('click', async () => {
    if (!cropper) return;

    // Cropper.js automatically applies rotation to the output canvas!
    const rawCroppedCanvas = cropper.getCroppedCanvas();
    
    const scaleFactor = 3;
    croppedPreviewCanvas.width = rawCroppedCanvas.width * scaleFactor;
    croppedPreviewCanvas.height = rawCroppedCanvas.height * scaleFactor;
    
    previewCtx.drawImage(rawCroppedCanvas, 0, 0, croppedPreviewCanvas.width, croppedPreviewCanvas.height);

    const imageData = previewCtx.getImageData(0, 0, croppedPreviewCanvas.width, croppedPreviewCanvas.height);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;
        const color = gray < 140 ? 0 : 255; 
        data[i] = data[i + 1] = data[i + 2] = color;
    }
    previewCtx.putImageData(imageData, 0, 0);

    cropScreen.style.display = "none";
    modal.style.display = "flex";
    closeModalBtn.style.display = "none";
    debugText.value = "";
    
    modalStatus.innerText = "Scanning aligned area... Please wait.";
    modalStatus.style.color = "blue";

    try {
        const result = await Tesseract.recognize(croppedPreviewCanvas, 'eng', {
            tessedit_char_whitelist: '0123456789'
        });
        
        let extractedText = result.data.text;
        extractedText = extractedText.replace(/\s+/g, ''); 
        
        debugText.value = extractedText; 
        
        const pattern = /(\d{6,8})/;
        const match = extractedText.match(pattern);

        if (match && match[1]) {
            const lrNumber = match[1];
            modalStatus.innerText = `Success! Waybill: ${lrNumber}`;
            modalStatus.style.color = "green";
            
            downloadImage(fullImageDataUrl, `${lrNumber}.jpg`);
        } else {
            modalStatus.innerText = "No valid 6-8 digit number found.";
            modalStatus.style.color = "red";
        }
    } catch (error) {
        modalStatus.innerText = "Error scanning image.";
        modalStatus.style.color = "red";
    }

    closeModalBtn.style.display = "inline-block";
});

closeModalBtn.addEventListener('click', () => { 
    modal.style.display = "none"; 
    homeScreen.style.display = "block"; 
});

captureBtn.addEventListener('click', () => {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    openCropper(canvas.toDataURL('image/jpeg', 1.0));
});

fileUpload.addEventListener('change', (event) => {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) { openCropper(e.target.result); }
    reader.readAsDataURL(file);
});

function downloadImage(dataUrl, filename) {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

startCamera();