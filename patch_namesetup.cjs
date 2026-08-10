const fs = require('fs');
let code = fs.readFileSync('src/components/NameSetupModal.tsx', 'utf-8');

const compressImageCode = `
  const compressImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) return resolve(event.target?.result as string);
          
          let width = img.width;
          let height = img.height;
          const maxDim = 400; 
          if (width > height) {
            if (width > maxDim) {
              height *= maxDim / width;
              width = maxDim;
            }
          } else {
            if (height > maxDim) {
              width *= maxDim / height;
              height = maxDim;
            }
          }
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.5));
        };
        img.onerror = (err) => reject(err);
      };
      reader.onerror = (err) => reject(err);
    });
  };
`;

code = code.replace('  if (!isOpen) return null;', compressImageCode + '\n  if (!isOpen) return null;');

const handleUploadReplace = `
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      alert('Selected image size is too large. Please select a photo under 5MB.');
      return;
    }

    try {
      const compressedBase64 = await compressImage(file);
      setAvatarUrl(compressedBase64);
    } catch (err) {
      console.error(err);
      alert('Failed to process image');
    }
  };
`;

code = code.replace(/  const handleFileUpload = \(e: React.ChangeEvent<HTMLInputElement>\) => \{[\s\S]*?  \};\n/g, handleUploadReplace);

fs.writeFileSync('src/components/NameSetupModal.tsx', code);
