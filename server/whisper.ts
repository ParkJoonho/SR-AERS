import { HfInference } from '@huggingface/inference';
import { Readable } from 'stream';

// API 키와 함께 HfInference 초기화
const hf = process.env.HUGGINGFACE_API_KEY ? new HfInference(process.env.HUGGINGFACE_API_KEY) : null;

// 음성을 텍스트로 변환 (Whisper 모델 사용)
export async function transcribeAudio(audioBuffer: Buffer): Promise<string> {
  if (!hf || !process.env.HUGGINGFACE_API_KEY) {
    throw new Error('음성 인식을 위해 브라우저의 음성 인식 기능을 사용해 주세요.');
  }

  try {
    
    // Whisper Base 모델 사용 (안정적인 음성 인식)
    const response = await hf.automaticSpeechRecognition({
      model: 'openai/whisper-base',
      data: audioBuffer,
    });

    const transcription = response.text?.trim() || '';
    return transcription || '음성을 인식할 수 없습니다. 다시 시도해 주세요.';
  } catch (error: any) {
    console.error('Whisper 음성 인식 오류:', error);
    throw new Error('Whisper 음성 인식에 실패했습니다: ' + error.message);
  }
}

// Base64 오디오를 텍스트로 변환
export async function transcribeBase64Audio(base64Audio: string): Promise<string> {
  try {
    // Base64에서 데이터 부분 추출 (data:audio/... 제거)
    const base64Data = base64Audio.includes(',') 
      ? base64Audio.split(',')[1] 
      : base64Audio;
    
    const audioBuffer = Buffer.from(base64Data, 'base64');
    return await transcribeAudio(audioBuffer);
  } catch (error: any) {
    console.error('Base64 오디오 변환 오류:', error);
    throw new Error('오디오 데이터 처리에 실패했습니다: ' + error.message);
  }
}

// 한국어 음성 인식 최적화 (Whisper 사용)
export async function transcribeKoreanAudio(audioBuffer: Buffer): Promise<string> {
  try {
    
    // Whisper 모델로 한국어 음성 인식
    const transcription = await transcribeAudio(audioBuffer);
    
    // 한국어 후처리
    const cleanedTranscription = transcription
      .replace(/\s+/g, ' ')  // 공백 정규화
      .replace(/[.]{2,}/g, '.')  // 연속된 마침표 정리
      .replace(/[?]{2,}/g, '?')  // 연속된 물음표 정리
      .trim();
    
    
    return cleanedTranscription || '음성을 인식할 수 없습니다. 다시 시도해 주세요.';
  } catch (error: any) {
    console.error('Qwen2.5-8B 한국어 음성 인식 오류:', error);
    
    // 에러를 그대로 전달
    throw error;
  }
}