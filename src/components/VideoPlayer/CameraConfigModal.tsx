import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalCloseButton,
  ModalBody,
  FormControl,
  FormLabel,
  Input,
  Button,
  VStack,
  FormErrorMessage,
  Text,
} from "@chakra-ui/react";
import useRheedCameraConfig from "../../hooks/useRheedCameraConfig";
import { useForm } from "react-hook-form";
import { useEffect } from "react";

export interface CameraConfigModalProps {
  isCameraConfig: boolean;
  setIsCameraConfig: (isOpen: boolean) => void;
}

export interface CameraConfigForm {
  exposure_time: number;
  gain: number;
}

const CameraConfigModal = ({
  isCameraConfig,
  setIsCameraConfig,
}: CameraConfigModalProps) => {
  const { cameraConfig, updateCameraConfig, status } = useRheedCameraConfig(isCameraConfig);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset
  } = useForm<CameraConfigForm>({
    defaultValues: cameraConfig,
  });

  useEffect(() => {
    // console.log("camera config updated", cameraConfig);
    reset(cameraConfig);
  }, [cameraConfig, reset]);

  const onSubmit = (data: CameraConfigForm) => {
    updateCameraConfig(data);
    // setIsCameraConfig(false);
  };

  return (
    <Modal isOpen={isCameraConfig} onClose={() => setIsCameraConfig(false)}>
      {/* <ModalOverlay /> */}
      <ModalContent>
        <ModalHeader>Camera Configuration</ModalHeader>
        <ModalCloseButton />
        <ModalBody pb={6}>
          <form onSubmit={handleSubmit(onSubmit)}>
            <VStack spacing={4}>
              <FormControl isInvalid={!!errors.exposure_time}>
                <FormLabel>Exposure Time (μs)</FormLabel>
                <Input
                  type="number"
                  placeholder="Enter exposure time"
                  {...register("exposure_time", {
                    required: "Exposure time is required",
                    valueAsNumber: true,
                    min: {
                      value: 0,
                      message: "Exposure time must be positive",
                    },
                  })}
                />
                <FormErrorMessage>
                  {errors.exposure_time && errors.exposure_time.message}
                </FormErrorMessage>
              </FormControl>

              <FormControl isInvalid={!!errors.gain}>
                <FormLabel>Gain</FormLabel>
                <Input
                  type="number"
                  step={1}
                  placeholder="Enter gain value (0-240)"
                  {...register("gain", {
                    required: "Gain is required",
                    valueAsNumber: true,
                    validate: (v) => Number.isInteger(v) || "Gain is a whole number",
                    min: {
                      value: 0,
                      message: "Gain must be positive",
                    },
                    max: {
                      value: 240,
                      message: "Gain must be less than 240",
                    },
                  })}
                />
                <FormErrorMessage>
                  {errors.gain && errors.gain.message}
                </FormErrorMessage>
              </FormControl>

              <Button type="submit" colorScheme="blue" mr={3} isLoading={status.kind === "saving"}>
                Save Changes
              </Button>
              {status.kind === "saved" && (
                <Text fontSize="sm" color="green.500">Applied</Text>
              )}
              {status.kind === "error" && (
                <Text fontSize="sm" color="red.500" role="alert">{status.message}</Text>
              )}
            </VStack>
          </form>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
};

export default CameraConfigModal;
